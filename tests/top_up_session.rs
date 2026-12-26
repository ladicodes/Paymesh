use anchor_lang::{prelude::Pubkey, InstructionData, ToAccountMetas};
use paymesh::{
    constants::MIN_SESSION_SECS,
    errors::PaymeshError,
    instructions::{ModelUsage, SessionToppedUp},
    state::{Config, Session, Vault},
};
use solana_transaction::{Instruction, InstructionError, TransactionError};

use crate::common::{self, address, pubkey, read, seed_account, Actor, TestEnv};

const MODEL_ID: u16 = 42;
const DEPOSIT: u64 = 1_000;
const CAP: u64 = 300;
const HOUR: i64 = 3_600;

struct Fixture {
    env: TestEnv,
    vault: Pubkey,
    session: Pubkey,
}

impl Fixture {
    fn new() -> Self {
        let mut env = common::setup();
        common::init_config(&mut env);
        let mut config = read::<Config>(&env.svm, common::config_pda());
        config.provider = env.key(Actor::Bob);
        seed_account(&mut env.svm, common::config_pda(), &config);
        common::seed_model(&mut env.svm, MODEL_ID);
        let vault = common::funded_vault(&mut env, Actor::Alice, DEPOSIT);
        let session = common::open_session(&mut env, Actor::Alice, CAP, HOUR, MODEL_ID);
        Self {
            env,
            vault,
            session,
        }
    }

    fn vault(&self) -> Vault {
        read(&self.env.svm, self.vault)
    }

    fn session(&self) -> Session {
        read(&self.env.svm, self.session)
    }

    fn ix(&self, who: Actor, vault: Pubkey, amount: u64) -> Instruction {
        Instruction {
            program_id: address(paymesh::id()),
            accounts: paymesh::accounts::TopUpSession {
                user: self.env.key(who),
                vault,
                session: self.session,
                config: common::config_pda(),
            }
            .to_account_metas(None),
            data: paymesh::instruction::TopUpSession { amount }.data(),
        }
    }

    fn fails(&mut self, who: Actor, vault: Pubkey, amount: u64, error: PaymeshError) {
        let before = (
            self.env.svm.get_account(&address(self.vault)),
            self.env.svm.get_account(&address(self.session)),
        );
        let ix = self.ix(who, vault, amount);
        let failure = self.env.send(who, ix).unwrap_err();
        assert_eq!(
            failure.err,
            TransactionError::InstructionError(0, InstructionError::Custom(u32::from(error))),
            "{}",
            failure.meta.pretty_logs()
        );
        let after = (
            self.env.svm.get_account(&address(self.vault)),
            self.env.svm.get_account(&address(self.session)),
        );
        assert_eq!(after, before);
    }

    fn set_time(&mut self, unix_timestamp: i64) {
        let mut clock = self.env.svm.get_sysvar::<anchor_lang::prelude::Clock>();
        clock.unix_timestamp = unix_timestamp;
        self.env.svm.set_sysvar(&clock);
    }

    /// Bills `charge` at one unit per million prompt tokens, the seeded rate.
    fn settle(&mut self, charge: u64) -> Result<(), TransactionError> {
        let ix = Instruction {
            program_id: address(paymesh::id()),
            accounts: common::with_models(
                paymesh::accounts::SettleSessionUsage {
                    relayer: self.env.key(Actor::Relayer),
                    vault: self.vault,
                    vault_ata: pubkey(self.env.vault_ata(self.vault)),
                    session: self.session,
                    config: common::config_pda(),
                    provider_ata: pubkey(self.env.ata(Actor::Bob)),
                    token_program: pubkey(self.env.token_program),
                    mint: pubkey(self.env.mint),
                    beneficiary: self.env.key(Actor::Alice),
                }
                .to_account_metas(None),
                &[MODEL_ID],
            ),
            data: paymesh::instruction::SettleSessionUsage {
                usage: vec![ModelUsage {
                    model_id: MODEL_ID,
                    prompt_tokens: charge * 1_000_000,
                    completion_tokens: 0,
                }],
            }
            .data(),
        };
        self.env
            .send(Actor::Relayer, ix)
            .map(|_| ())
            .map_err(|failure| failure.err)
    }
}

#[test]
fn raises_the_cap_and_changes_nothing_else() {
    let mut f = Fixture::new();
    let before = f.session();
    let ix = f.ix(Actor::Alice, f.vault, 200);
    let meta = f.env.send(Actor::Alice, ix).unwrap();

    let after = f.session();
    assert_eq!(after.reserved_amount, CAP + 200);
    assert_eq!(after.expires_at, before.expires_at);
    assert_eq!(after.relayer, before.relayer);
    assert_eq!(after.beneficiary, before.beneficiary);
    assert_eq!(after.allowed_models, before.allowed_models);
    assert_eq!(after.session_id, before.session_id);

    let vault = f.vault();
    assert_eq!(vault.balance, DEPOSIT);
    assert_eq!(vault.total_reserved, CAP + 200);
    assert_eq!(vault.session_counter, 1);
    common::assert_vault_matches_ata(&f.env, f.vault);

    let events = common::events::<SessionToppedUp>(&meta);
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].session, f.session);
    assert_eq!(events[0].vault, f.vault);
    assert_eq!(events[0].amount, 200);
    assert_eq!(events[0].reserved_amount, CAP + 200);
}

#[test]
fn can_lock_everything_that_is_free_but_no_more() {
    let mut f = Fixture::new();
    let free = DEPOSIT - CAP;
    f.fails(
        Actor::Alice,
        f.vault,
        free + 1,
        PaymeshError::InsufficientUnreservedBalance,
    );
    f.fails(
        Actor::Alice,
        f.vault,
        u64::MAX,
        PaymeshError::InsufficientUnreservedBalance,
    );
    let ix = f.ix(Actor::Alice, f.vault, free);
    f.env.send(Actor::Alice, ix).unwrap();
    assert_eq!(f.vault().total_reserved, DEPOSIT);
    f.fails(
        Actor::Alice,
        f.vault,
        1,
        PaymeshError::InsufficientUnreservedBalance,
    );
}

#[test]
fn rejects_zero() {
    let mut f = Fixture::new();
    f.fails(Actor::Alice, f.vault, 0, PaymeshError::ZeroAmount);
}

#[test]
fn only_the_owner_can_top_up() {
    let mut f = Fixture::new();
    f.fails(Actor::Attacker, f.vault, 100, PaymeshError::Unauthorized);
    f.fails(Actor::Relayer, f.vault, 100, PaymeshError::Unauthorized);
}

#[test]
fn a_session_takes_money_only_from_its_own_vault() {
    let mut f = Fixture::new();
    let other = common::funded_vault(&mut f.env, Actor::Attacker, DEPOSIT);
    f.fails(
        Actor::Attacker,
        other,
        100,
        PaymeshError::SessionVaultMismatch,
    );
    assert_eq!(read::<Vault>(&f.env.svm, other).total_reserved, 0);
}

#[test]
fn an_expired_session_cannot_be_topped_up() {
    let mut f = Fixture::new();
    let expires_at = f.session().expires_at;
    f.set_time(expires_at);
    f.fails(Actor::Alice, f.vault, 100, PaymeshError::SessionExpired);
    f.set_time(expires_at - MIN_SESSION_SECS);
    let ix = f.ix(Actor::Alice, f.vault, 100);
    f.env.send(Actor::Alice, ix).unwrap();
}

#[test]
fn stops_while_the_protocol_is_paused() {
    let mut f = Fixture::new();
    let mut config = read::<Config>(&f.env.svm, common::config_pda());
    config.paused = true;
    seed_account(&mut f.env.svm, common::config_pda(), &config);
    f.fails(Actor::Alice, f.vault, 100, PaymeshError::ProtocolPaused);
}

#[test]
fn settlement_can_charge_up_to_the_new_cap_and_frees_all_of_it() {
    let mut f = Fixture::new();
    assert_eq!(
        f.settle(CAP + 200).unwrap_err(),
        TransactionError::InstructionError(
            0,
            InstructionError::Custom(u32::from(PaymeshError::ChargeExceedsReservation))
        )
    );
    let ix = f.ix(Actor::Alice, f.vault, 200);
    f.env.send(Actor::Alice, ix).unwrap();
    f.settle(CAP + 200).unwrap();
    let vault = f.vault();
    assert_eq!(vault.balance, DEPOSIT - CAP - 200);
    assert_eq!(vault.total_reserved, 0);
    common::assert_vault_matches_ata(&f.env, f.vault);
}

#[test]
fn reclaim_frees_the_topped_up_cap() {
    let mut f = Fixture::new();
    let ix = f.ix(Actor::Alice, f.vault, 200);
    f.env.send(Actor::Alice, ix).unwrap();
    let expires_at = f.session().expires_at;
    f.set_time(expires_at + 1);
    let reclaim = Instruction {
        program_id: address(paymesh::id()),
        accounts: paymesh::accounts::ReclaimExpiredSession {
            user: f.env.key(Actor::Alice),
            vault: f.vault,
            session: f.session,
        }
        .to_account_metas(None),
        data: paymesh::instruction::ReclaimExpiredSession {}.data(),
    };
    f.env.send(Actor::Alice, reclaim).unwrap();
    let vault = f.vault();
    assert_eq!(vault.balance, DEPOSIT);
    assert_eq!(vault.total_reserved, 0);
}
