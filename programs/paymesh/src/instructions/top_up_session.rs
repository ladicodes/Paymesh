use anchor_lang::prelude::*;

use crate::{
    constants::{CONFIG_SEED, SESSION_SEED, VAULT_SEED},
    errors::PaymeshError,
    state::{Config, PayerKind, Session, Vault},
};

#[derive(Accounts)]
pub struct TopUpSession<'info> {
    pub user: Signer<'info>,
    #[account(
        mut,
        seeds = [VAULT_SEED, vault.owner.as_ref(), vault.mint.as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        mut,
        seeds = [SESSION_SEED, session.payer_account.as_ref(), &session.session_id.to_le_bytes()],
        bump = session.bump
    )]
    pub session: Account<'info, Session>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
}

/// Raises the cap of an open session from the vault's unreserved balance. The relayer, the models and
/// the end date stay as they were, so keys bound to the session keep working.
pub fn handle_top_up_session(ctx: Context<TopUpSession>, amount: u64) -> Result<()> {
    require!(!ctx.accounts.config.paused, PaymeshError::ProtocolPaused);
    let vault = &mut ctx.accounts.vault;
    let session = &mut ctx.accounts.session;
    require_keys_eq!(
        ctx.accounts.user.key(),
        vault.owner,
        PaymeshError::Unauthorized
    );
    require!(
        session.payer_kind == PayerKind::Vault && session.payer_account == vault.key(),
        PaymeshError::SessionVaultMismatch
    );
    require!(amount > 0, PaymeshError::ZeroAmount);
    require!(
        Clock::get()?.unix_timestamp < session.expires_at,
        PaymeshError::SessionExpired
    );

    let available = vault
        .balance
        .checked_sub(vault.total_reserved)
        .ok_or(PaymeshError::MathOverflow)?;
    require!(
        amount <= available,
        PaymeshError::InsufficientUnreservedBalance
    );
    vault.total_reserved = vault
        .total_reserved
        .checked_add(amount)
        .ok_or(PaymeshError::MathOverflow)?;
    session.reserved_amount = session
        .reserved_amount
        .checked_add(amount)
        .ok_or(PaymeshError::MathOverflow)?;

    emit!(SessionToppedUp {
        session: session.key(),
        vault: vault.key(),
        session_id: session.session_id,
        amount,
        reserved_amount: session.reserved_amount,
    });
    Ok(())
}

#[event]
pub struct SessionToppedUp {
    pub session: Pubkey,
    pub vault: Pubkey,
    pub session_id: u64,
    pub amount: u64,
    /// The cap after the top-up.
    pub reserved_amount: u64,
}
