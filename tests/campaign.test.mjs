import test from 'node:test';
import assert from 'node:assert/strict';
import { nextCampaignLevel } from '../src/campaign.js';
test('all five score thresholds lead to the sixth and final stage', () => {
  let stage = 1;
  for (const points of [100,200,300,400,500]) {
    assert.equal(nextCampaignLevel(stage, points - 1),stage);
    assert.equal(nextCampaignLevel(stage, points),stage + 1);
    stage++;
  }
  assert.equal(nextCampaignLevel(stage,2000),6);
});
