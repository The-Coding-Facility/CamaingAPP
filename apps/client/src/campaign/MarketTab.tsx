import { useState } from "react";
import { useTranslation } from "react-i18next";
import { researchPayable, viewTradeQuote, type Command, type MerchantOffer, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { useLocalized } from "../state/localized.js";
import { fmt, resourceName } from "./economy-text.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  /** Merchant offers can be used in the orders phase and the intermission. */
  canBuyFromMerchant?: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
}

/** World market (spec §8, §9.10): prices with trend, buy/sell with the engine's own price math. */
export function MarketTab({ view, mode, canAct, canBuyFromMerchant = false, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [picked, setPicked] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const me = view.me;
  // Knowledge is Power: prestige has no market price but can be bought with research points.
  const goods = Object.entries(mode.resources).filter(([id, r]) => r.market || (id === "prestige" && me && researchPayable(mode, me, id)));
  const gold = me?.resources.gold ?? 0;
  const points = me?.resources.research_points ?? 0;
  const barredUntil = me ? view.bans.find((b) => b.kind === "rumor" && b.target === me.id && b.untilRound >= view.round)?.untilRound : undefined;
  const trading = canAct && barredUntil === undefined;

  const pick = (id: string) => {
    setPicked(picked === id ? null : id);
    setAmount(1);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {(me?.merchants ?? []).map((offer) => (
        <MerchantPanel key={offer.id} offer={offer} mode={mode} gold={gold} busy={busy} canBuy={canBuyFromMerchant} onCommand={onCommand} />
      ))}
      {barredUntil !== undefined && (
        <p className="wf-panel" role="status" style={{ margin: 0, borderColor: "var(--wf-warn)", color: "var(--wf-warn)" }}>
          {t("market.barred", { round: barredUntil })}
        </p>
      )}
      <section className="wf-panel" aria-labelledby="wf-market-title" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <header style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <h3 id="wf-market-title" className="wf-kicker" style={{ margin: 0, flex: 1 }}>
            {t("market.prices")}
          </h3>
          {me && <span className="wf-mono" style={{ fontSize: 13 }}>{t("market.gold", { n: fmt(gold) })}</span>}
        </header>
        <div aria-hidden="true" className="wf-muted wf-mono" style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: 10, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", padding: "0 2px" }}>
          <span />
          <span>{me ? t("market.stock") : ""}</span>
          <span>{t("market.trend")}</span>
          <span>{t("market.price")}</span>
        </div>
        <div role="list">
          {goods.map(([id, r]) => {
            const onMarket = !!r.market;
            const price = onMarket ? (view.market.prices[id] ?? r.market!.start) : mode.rules.abilities.prestigeResearchPrice;
            const start = onMarket ? (view.market.start[id] ?? r.market!.start) : price;
            const trend = start > 0 ? Math.round(((price - start) / start) * 100) : 0;
            const stock = me?.resources[id] ?? 0;
            const open = picked === id && !!me && trading;
            const buy = open && onMarket && !r.saleOnly ? viewTradeQuote(view, mode, id, amount, "buy") : null;
            const sell = open && onMarket ? viewTradeQuote(view, mode, id, amount, "sell") : null;
            const byPoints = open && me && researchPayable(mode, me, id) ? viewTradeQuote(view, mode, id, amount, "buy", "research_points") : null;
            return (
              <div key={id} role="listitem">
                <button type="button" className="wf-res-row" style={{ gridTemplateColumns: "1fr auto auto auto" }} aria-expanded={open} disabled={!me || !trading} onClick={() => pick(id)}>
                  <span>
                    {resourceName(mode, loc, id)}
                    {r.saleOnly && (
                      <span className="wf-mono" style={{ fontSize: 10, marginLeft: 6, padding: "1px 5px", border: "1px solid var(--wf-line-soft)", color: "var(--wf-warn)" }}>
                        {t("market.saleOnly")}
                      </span>
                    )}
                  </span>
                  {me ? <span className="wf-muted wf-mono" style={{ fontSize: 12 }}>{fmt(stock)}</span> : <span />}
                  <span className="wf-mono" style={{ fontSize: 12 }} data-sign={trend > 0 ? "positive" : trend < 0 ? "negative" : "zero"}>
                    <span style={{ color: trend === 0 ? "var(--wf-text-3)" : "var(--wf-text-2)" }} title={t("market.trend")}>
                      {trend > 0 ? `▲ ${trend}%` : trend < 0 ? `▼ ${-trend}%` : "·"}
                    </span>
                  </span>
                  <strong className="wf-mono">{Math.round(price)}</strong>
                </button>
                {open && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "8px 2px 12px", borderBottom: "1px solid var(--wf-line-soft)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <Button style={{ minHeight: 36, padding: "0 10px" }} aria-label={t("market.less")} disabled={amount <= 1} onClick={() => setAmount(Math.max(1, amount - (amount > 10 ? 10 : 1)))}>
                        −
                      </Button>
                      <input
                        className="wf-input wf-mono"
                        type="number"
                        min={1}
                        max={100000}
                        aria-label={t("market.amount")}
                        value={amount}
                        onChange={(e) => setAmount(Math.min(100000, Math.max(1, Math.floor(Number(e.target.value) || 1))))}
                        style={{ width: 90, minHeight: 36, textAlign: "center" }}
                      />
                      <Button style={{ minHeight: 36, padding: "0 10px" }} aria-label={t("market.more")} onClick={() => setAmount(amount + (amount >= 10 ? 10 : 1))}>
                        +
                      </Button>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {buy && (
                        <Button variant="primary" disabled={busy || buy.total > gold} onClick={() => onCommand({ type: "trade", resourceId: id, amount, side: "buy" })}>
                          {t("market.buy", { amount, total: buy.total })}
                        </Button>
                      )}
                      {byPoints && (
                        <Button variant={buy ? "default" : "primary"} disabled={busy || byPoints.total > points} onClick={() => onCommand({ type: "trade", resourceId: id, amount, side: "buy", pay: "research_points" })}>
                          {t("market.buyPoints", { amount, total: byPoints.total })}
                        </Button>
                      )}
                      {sell && (
                        <Button disabled={busy || stock < amount} onClick={() => onCommand({ type: "trade", resourceId: id, amount, side: "sell" })}>
                          {t("market.sell", { amount, total: sell.total })}
                        </Button>
                      )}
                    </div>
                    {((buy && buy.total > gold) || (sell && stock < amount) || (byPoints && byPoints.total > points)) && (
                      <span className="wf-muted" style={{ fontSize: 12 }}>
                        {[buy && buy.total > gold ? t("market.notEnoughGold") : "", sell && stock < amount ? t("market.notEnoughStock") : "", byPoints && byPoints.total > points ? t("market.notEnoughPoints") : ""].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** A merchant after a won battle (spec §9.18): only the winner buys; offers leave after the next round. */
function MerchantPanel({ offer, mode, gold, busy, canBuy, onCommand }: { offer: MerchantOffer; mode: ModeData; gold: number; busy: boolean; canBuy: boolean; onCommand(cmd: Command): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const titleId = `wf-merchant-${offer.id}`;
  return (
    <section className="wf-panel" aria-labelledby={titleId} style={{ display: "flex", flexDirection: "column", gap: 6, borderColor: "var(--wf-accent)" }}>
      <header style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <h3 id={titleId} className="wf-kicker" style={{ margin: 0, flex: 1 }}>
          {t("market.merchantTitle", { name: loc(mode.merchants.types[offer.type].name) })}
        </h3>
        <span className="wf-muted" style={{ fontSize: 12 }}>{t("market.merchantExpires", { n: offer.expiresRound })}</span>
      </header>
      {offer.lines.map((l) => {
        const amount = Math.min(amounts[l.id] ?? 1, Math.max(1, l.left));
        const name = l.resourceId ? resourceName(mode, loc, l.resourceId) : (l.item?.name ?? "?");
        return (
          <div key={l.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", borderTop: "1px solid var(--wf-line-soft)", paddingTop: 6 }}>
            <span style={{ flex: 1, minWidth: 140 }}>
              <strong>{name}</strong>
              {l.item?.description && <span className="wf-muted" style={{ fontSize: 12 }}> · {l.item.description}</span>}
            </span>
            <span className="wf-mono" style={{ fontSize: 12 }}>{l.price}</span>
            <span className="wf-muted" style={{ fontSize: 12 }}>{t("market.left", { n: l.left })}</span>
            {l.left > 1 && (
              <input
                className="wf-input wf-mono"
                type="number"
                min={1}
                max={l.left}
                aria-label={`${t("market.amount")} ${name}`}
                value={amount}
                onChange={(e) => setAmounts({ ...amounts, [l.id]: Math.min(l.left, Math.max(1, Math.floor(Number(e.target.value) || 1))) })}
                style={{ width: 70, minHeight: 32, textAlign: "center" }}
              />
            )}
            <Button variant="primary" style={{ minHeight: 32 }} disabled={!canBuy || busy || l.left < 1 || l.price * amount > gold} onClick={() => onCommand({ type: "merchantBuy", offerId: offer.id, lineId: l.id, amount })}>
              {t("market.buy", { amount, total: l.price * amount })}
            </Button>
          </div>
        );
      })}
    </section>
  );
}
