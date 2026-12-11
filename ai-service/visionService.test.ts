import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCategoryDefaultShelfLifeHours,
  normalizeVisionEstimate,
} from './visionService';

test('normalizeVisionEstimate approves Fresh items >= 0.70 confidence and rounds shelf life to 0.5h', () => {
  const result = normalizeVisionEstimate(
    {
      status: 'Fresh',
      confidence: 0.91,
      quality_score: 94,
      estimated_shelf_life_hours: 4.4,
      storage_guidance: 'Keep sealed above 60°C until pickup.',
      recommendation: 'Freshly packed trays with clean foil seals.',
    },
    'Cooked Meals',
    'gemini-4-hydrogen'
  );

  assert.equal(result.safety_approved, true);
  assert.equal(result.status, 'Fresh');
  assert.equal(result.confidence, 0.91);
  assert.equal(result.quality_score, 94);
  assert.equal(result.estimated_shelf_life_hours, 4.5);
  assert.equal(result.storage_guidance, 'Keep sealed above 60°C until pickup.');
});

test('normalizeVisionEstimate blocks Spoiled items and forces 0h shelf life', () => {
  const result = normalizeVisionEstimate(
    {
      status: 'Spoiled',
      confidence: 0.95,
      quality_score: 12,
      estimated_shelf_life_hours: 5,
      recommendation: 'Visible mold spotted on surface.',
    },
    'Bakery',
    'gemini-4-hydrogen'
  );

  assert.equal(result.safety_approved, false);
  assert.equal(result.status, 'Spoiled');
  assert.equal(result.estimated_shelf_life_hours, 0);
  assert.equal(result.quality_score, 12);
});

test('normalizeVisionEstimate downgrades low-confidence Fresh items to Flagged for Review', () => {
  const result = normalizeVisionEstimate(
    {
      status: 'Fresh',
      confidence: 0.52,
      quality_score: 64,
    },
    'Raw Produce',
    'gemini-3.1-flash-lite'
  );

  assert.equal(result.safety_approved, false);
  assert.equal(result.status, 'Flagged for Review');
  assert.equal(result.estimated_shelf_life_hours, getCategoryDefaultShelfLifeHours('Raw Produce'));
});
