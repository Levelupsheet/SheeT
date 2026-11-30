// A cleared score threshold advances one stage per update, ending at the boss stage.
export function nextCampaignLevel(level, score, finalLevel = 6) {
  return level < finalLevel && score >= level * 100 ? level + 1 : level;
}
