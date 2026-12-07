export type ThemeId = "fantasy" | "scifi";
export type CampaignTheme = ThemeId | "player";

/** Inside a campaign the host's theme wins unless the host leaves it to each player. */
export function resolveTheme(user: ThemeId, campaign?: CampaignTheme): ThemeId {
  return campaign && campaign !== "player" ? campaign : user;
}
