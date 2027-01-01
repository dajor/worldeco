import { VARIABLES, qualityOf } from './simulation.js';

const SHORT = { 0: 'SAN', 1: 'PRD', 2: 'UMW', 3: 'AUF', 4: 'LQ', 5: 'RATE', 6: 'BEV', 7: 'POL' };

export function eventRiskPreview(choice, currentValues) {
  if (!choice) return { chips: [], notes: [], certainty: 'gering' };
  const chips = [];
  const notes = [];
  const vals = choice.values || {};
  for (const [kStr, amount] of Object.entries(vals)) {
    const k = Number(kStr);
    const dir = amount > 0 ? '↑' : amount < 0 ? '↓' : '→';
    const qBefore = qualityOf(k, currentValues[k]);
    const qAfter = qualityOf(k, currentValues[k] + amount);
    const qDiff = qAfter - qBefore;
    const tone = qDiff > 0.01 ? 'good' : qDiff < -0.01 ? 'bad' : 'mid';
    chips.push({ label: `${SHORT[k] || VARIABLES[k].short} ${dir}`, tone, title: `${VARIABLES[k].name} tendenziell ${amount > 0 ? 'steigend' : 'sinkend'}` });
  }
  if (choice.apDelta) {
    notes.push(choice.apDelta > 0 ? 'Budget tendenziell entlastet' : 'Budget tendenziell belastet');
  }
  if (choice.debtDelta) notes.push(choice.debtDelta > 0 ? 'Staatschulden steigen' : 'Staatschulden sinken');
  if (choice.delayed?.length) notes.push(`zeitverzögerte Spätfolge in ${choice.delayed.length === 1 ? 'einem Bereich' : `${choice.delayed.length} Bereichen`} (Richtung & Stärke unsicher)`);
  if (choice.modifiers?.length) notes.push('längerfristige Folgewirkung über mehrere Jahre');
  notes.push('Rückkopplungen im Netz können Folgewerte noch verstärken oder drehen');
  const certainty = choice.delayed?.length || choice.modifiers?.length ? 'mittel bis gering' : 'mittel';
  return { chips, notes, certainty };
}
