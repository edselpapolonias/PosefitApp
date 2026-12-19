import React, { useId } from 'react';
import './FitnessProfileControls.css';

export function ChoiceCards({ label, options, value, onChange, compact = false }) {
  const groupName = useId();
  return (
    <div
      className={`fitness-choice-grid${compact ? ' fitness-choice-grid--compact' : ''}`}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((option) => {
        const selected = value === option.value;
        const labelId = `${groupName}-${option.value}-label`;
        const descriptionId = `${groupName}-${option.value}-description`;
        return (
          <label
            className={`fitness-choice${selected ? ' fitness-choice--selected' : ''}`}
            key={option.value}
          >
            <input
              className="fitness-choice__radio"
              type="radio"
              name={groupName}
              value={option.value}
              checked={selected}
              aria-labelledby={labelId}
              aria-describedby={option.description ? descriptionId : undefined}
              onChange={() => onChange(option.value)}
            />
            <span>
              <strong id={labelId}>{option.label}</strong>
              {option.description && <small id={descriptionId}>{option.description}</small>}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function AffectedAreaPicker({ options, value, onChange }) {
  const selectedAreas = Array.isArray(value) ? value : [];
  const toggleArea = (area) => {
    onChange(
      selectedAreas.includes(area)
        ? selectedAreas.filter((item) => item !== area)
        : [...selectedAreas, area],
    );
  };

  return (
    <div className="fitness-area-grid" role="group" aria-label="Areas affected">
      {options.map((option) => {
        const selected = selectedAreas.includes(option.value);
        return (
          <button
            className={`fitness-area${selected ? ' fitness-area--selected' : ''}`}
            key={option.value}
            type="button"
            role="checkbox"
            aria-checked={selected}
            onClick={() => toggleArea(option.value)}
          >
            <span aria-hidden="true"><i className={`fa-solid ${selected ? 'fa-check' : 'fa-plus'}`} /></span>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
