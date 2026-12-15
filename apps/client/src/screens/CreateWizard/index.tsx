import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type JSX } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useBackend } from "../../backend/context.js";
import { Button } from "../../components/Button.js";
import { ErrorBanner } from "../../components/ErrorBanner.js";
import { ScreenHeader } from "../../components/ScreenHeader.js";
import { errorText } from "../../state/session.js";
import { PageTransition, type PageDirection } from "../../theme/PageTransition.js";
import { buildInput, initialState, stepsFor, validateStep, withMode, type StepId, type WizardState } from "./state.js";
import { StepDetails, StepLabels, StepMap, StepMapKey, StepPlayers, StepRules, type StepProps } from "./steps.js";
import { StepFactionConfig, StepFactionCreator } from "./StepFactions.js";
import { StepPriceList } from "./StepPriceList.js";
import { TutorialCard, TutorialHelp } from "../../components/Tutorial.js";
import { useTutorial } from "../../state/tutorials.js";

const STEP_VIEW: Record<StepId, (p: StepProps) => JSX.Element> = {
  details: StepDetails,
  rules: StepRules,
  mapKey: StepMapKey,
  labels: StepLabels,
  map: StepMap,
  factionConfig: StepFactionConfig,
  factionCreator: StepFactionCreator,
  priceList: StepPriceList,
  players: StepPlayers,
};

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

/** Five-step campaign wizard (plus a Players step in Test mode). */
export function CreateWizard() {
  const { t } = useTranslation();
  const tip = useTutorial("wizard");
  const backend = useBackend();
  const navigate = useNavigate();
  const local = backend.kind === "local";
  const modesQ = useQuery({ queryKey: ["modes", backend.kind], queryFn: () => backend.listModes() });
  const modes = useMemo(() => modesQ.data ?? [], [modesQ.data]);
  const [s, setS] = useState<WizardState>(() => initialState());
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<PageDirection>("forward");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pick the first mode once the list has arrived.
  useEffect(() => {
    if (!s.modeId && modes[0]) setS((cur) => withMode(cur, modes[0]!));
  }, [modes, s.modeId]);

  const mode = modes.find((m) => m.id === s.modeId);
  const steps = stepsFor(local, mode);
  const step = steps[index]!;
  const errors = validateStep(step, s, mode, local);
  const valid = Object.keys(errors).length === 0;
  const last = index === steps.length - 1;
  const set = (patch: Partial<WizardState>) => setS((cur) => ({ ...cur, ...patch }));
  const chooseMode = (id: string) => {
    const m = modes.find((x) => x.id === id);
    if (m) setS((cur) => withMode(cur, m));
  };

  const go = (delta: number) => {
    setDirection(delta > 0 ? "forward" : "back");
    setIndex((i) => Math.min(Math.max(i + delta, 0), steps.length - 1));
  };

  const submit = async () => {
    // Every step must be valid, not just the last one.
    const bad = steps.findIndex((st) => Object.keys(validateStep(st, s, mode, local)).length > 0);
    if (bad >= 0) {
      setIndex(bad);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const c = await backend.createCampaign(buildInput(s, local, randomSeed(), mode));
      navigate(`/c/${c.id}`, { replace: true });
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  const View = STEP_VIEW[step];
  return (
    <main className="wf-page">
      <ScreenHeader title={t("wizard.title")} kicker={t("wizard.step", { n: index + 1, total: steps.length })} right={<TutorialHelp tip={tip} />} />
      <TutorialCard tip={tip} />
      <ol aria-label={t("wizard.title")} style={{ display: "flex", gap: 6, listStyle: "none", padding: 0, margin: "0 0 16px" }}>
        {steps.map((st, i) => (
          <li key={st} aria-current={i === index ? "step" : undefined} style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
            <span aria-hidden="true" style={{ height: 3, background: i <= index ? "var(--wf-accent)" : "var(--wf-line-soft)" }} />
            <span className="wf-mono" style={{ fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", color: i === index ? "var(--wf-text)" : "var(--wf-text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {t(`wizard.${st}`)}
            </span>
          </li>
        ))}
      </ol>
      <PageTransition pageKey={step} direction={direction}>
        <section className="wf-panel" style={{ padding: 16 }}>
          <h2 className="wf-title" style={{ fontSize: 20, marginBottom: 14 }}>
            {t(`wizard.${step}`)}
          </h2>
          <View s={s} set={set} errors={errors} modes={modes} mode={mode} local={local} chooseMode={chooseMode} />
        </section>
      </PageTransition>
      <ErrorBanner message={error} />
      <footer style={{ display: "flex", gap: 10, marginTop: 16 }}>
        <Button onClick={() => (index === 0 ? navigate("/") : go(-1))} style={{ flex: 1 }}>
          {index === 0 ? t("common.cancel") : t("common.back")}
        </Button>
        {last ? (
          <Button variant="primary" disabled={!valid || busy} onClick={submit} style={{ flex: 2 }}>
            {busy ? t("wizard.creating") : t("wizard.create")}
          </Button>
        ) : (
          <Button variant="primary" disabled={!valid} onClick={() => go(1)} style={{ flex: 2 }}>
            {t("common.next")}
          </Button>
        )}
      </footer>
    </main>
  );
}
