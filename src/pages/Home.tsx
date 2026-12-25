import { useNavigate } from "@solidjs/router";
import { Errored, For, Loading, Show, createSignal } from "solid-js";
import { api } from "../lib/operations";
import { DisciplineField } from "../DisciplineField";
import { NameField } from "../NameField";
import { ErrorNotice, errorFallback, errorMessage } from "../ErrorFallback";
import { FormatFieldset, type FormatFamily } from "../FormatFieldset";
import { SetupNotice } from "../SetupNotice";
import { StatusBadge } from "../StatusBadge";
import { useI18n } from "../i18n";
import { ensureOrganizer } from "../lib/auth";
import { createBackendQuery, getBackendUrl, runMutation } from "../lib/backend";
import { useOrganizer } from "../organizer";
// fallow-ignore-next-line circular-dependency -- the official Solid Router 2 shape: the router lazy-imports pages (deferred dynamic import), pages link back through Router.paths; no init-order hazard
import { Router } from "../router";

export default function Home() {
  return (
    <Show when={getBackendUrl()} fallback={<SetupNotice />}>
      <HomePage />
    </Show>
  );
}

function HomePage() {
  const { t } = useI18n();
  const organizer = useOrganizer();

  return (
    <div class="flex flex-col gap-10">
      <section class="flex flex-col gap-3">
        <h2 class="font-display text-xl font-medium">{t("home.heading")}</h2>
        <Errored fallback={errorFallback}>
          <Loading fallback={<p class="text-sm text-ink-muted">{t("home.checkingSession")}</p>}>
            <Show
              when={organizer()}
              fallback={<p class="text-sm text-ink-muted">{t("home.signedOut")}</p>}
            >
              <TournamentList />
            </Show>
          </Loading>
        </Errored>
      </section>
      <CreateForm />
    </div>
  );
}

function TournamentList() {
  const { t } = useI18n();
  const tournaments = createBackendQuery(api.tournaments.listMyTournaments, {});

  return (
    <Loading fallback={<p class="text-sm text-ink-muted">{t("app.loading")}</p>}>
      <ul class="flex flex-col gap-2">
        <For
          each={tournaments()}
          keyed={(row) => row.tournamentId}
          fallback={<li class="text-sm text-ink-muted">{t("home.empty")}</li>}
        >
          {(row) => (
            <li>
              <a
                href={Router.paths.t(row().tournamentId)}
                class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-ink-muted/30 bg-surface-raised px-4 py-3 transition-colors hover:border-accent"
              >
                <span class="font-display font-medium">{row().name}</span>
                <span class="text-sm text-ink-muted">{row().discipline}</span>
                <span class="text-sm text-ink-muted">{t(`format.${row().format.family}`)}</span>
                <span class="ms-auto">
                  <StatusBadge status={row().status} />
                </span>
              </a>
            </li>
          )}
        </For>
      </ul>
    </Loading>
  );
}

function CreateForm() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [name, setName] = createSignal("");
  const [discipline, setDiscipline] = createSignal("");
  const [family, setFamily] = createSignal<FormatFamily>("single_elimination");
  const [createError, setCreateError] = createSignal<string | null>(null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    // Unconfigured (no backend URL, or SSR): the pre-seam submit
    // silently did nothing here; the form only mounts under the
    // configured gate, so this is defence, not a state to surface.
    const configured = getBackendUrl();
    if (configured === undefined) return;
    setCreateError(null);
    try {
      await ensureOrganizer();
      const created = await runMutation(api.tournaments.createTournament, {
        name: name(),
        discipline: discipline(),
        format: { family: family() },
      });
      navigate(Router.paths.t(created.tournamentId));
    } catch (error) {
      setCreateError(errorMessage(error));
    }
  }

  return (
    <section class="flex max-w-xl flex-col gap-3">
      <h2 class="font-display text-xl font-medium">{t("home.create.heading")}</h2>
      <form class="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
        <NameField
          value={name()}
          onInput={(value) => setName(value)}
          placeholder={t("home.create.namePlaceholder")}
        />
        <DisciplineField value={discipline()} onInput={(value) => setDiscipline(value)} />
        <FormatFieldset value={family()} onChange={(next) => setFamily(next)} />
        <Show when={createError()}>{(message) => <ErrorNotice message={message()} />}</Show>
        <button
          type="submit"
          class="self-start rounded-md bg-accent px-4 py-2 font-medium text-surface transition-opacity hover:opacity-90"
        >
          {t("home.create.submit")}
        </button>
      </form>
    </section>
  );
}
