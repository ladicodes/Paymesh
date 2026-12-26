import { useId, useRef, useState } from "react";

import type { ModelInfo } from "../config";
import { ratePerMillion } from "../format";
import { Brand, type BrandName, brandOf } from "./Brand";
import { Icon } from "./icons";
import { listKeys, placeList } from "./Picker";

const LOGOS = 5;

/** One button that opens the list of models to tick, with the picked ones under it. */
export function ModelPicker({ models, chosen, max, decimals, onChange }: { models: ModelInfo[]; chosen: number[]; max: number; decimals: number; onChange: (ids: number[]) => void }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const picked = models.filter((model) => chosen.includes(model.id));
  const brands = [...new Set(picked.map((model) => brandOf(model.alias)))].filter((brand): brand is BrandName => brand !== null);
  const full = chosen.length >= max;
  const text = picked.length === 0 ? "Pick models" : `${picked.length} ${picked.length === 1 ? "model" : "models"} picked`;
  const toggle = (model: number) => onChange(chosen.includes(model) ? chosen.filter((entry) => entry !== model) : [...chosen, model]);

  return (
    <div className="model-picker">
      <button
        ref={button}
        type="button"
        className="picker wide"
        popoverTarget={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Models: ${text}`}
        disabled={models.length === 0}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          list.current?.showPopover();
        }}
      >
        <span>{text}</span>
        <span className="picked-logos">
          {brands.slice(0, LOGOS).map((brand) => (
            <Brand key={brand} name={brand} size={18} />
          ))}
        </span>
        <Icon name="next" size={15} />
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        role="listbox"
        aria-label="Models"
        aria-multiselectable
        className="picker-list model-list"
        onKeyDown={(event) => listKeys(event, button.current!, list.current!)}
        onToggle={(event) => {
          const shown = event.newState === "open";
          setOpen(shown);
          if (!shown) return;
          placeList(button.current!, list.current!);
          list.current?.querySelector<HTMLButtonElement>("[role=option]:not(:disabled)")?.focus();
        }}
      >
        {models.map((model) => {
          const on = chosen.includes(model.id);
          const brand = brandOf(model.alias);
          return (
            <button key={model.id} type="button" role="option" aria-selected={on} tabIndex={-1} disabled={!on && full} onClick={() => toggle(model.id)}>
              {brand ? <Brand name={brand} size={20} /> : null}
              <span>
                <strong>{model.alias}</strong>
                <small>
                  {ratePerMillion(model.promptRate, decimals)} / {ratePerMillion(model.completionRate, decimals)}
                </small>
              </span>
              <Icon name="check" size={16} />
            </button>
          );
        })}
      </div>
      {picked.length > 0 ? (
        <ul className="picked-models" aria-label="Picked models">
          {picked.map((model) => (
            <li key={model.id}>
              <button type="button" aria-label={`Remove ${model.alias}`} onClick={() => toggle(model.id)}>
                {model.alias} <Icon name="close" size={13} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
