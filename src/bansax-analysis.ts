import './bansax-analysis.css';
import {
  BANSAX_LAB_STORAGE_KEY,
  BANSAX_MODES,
  BANSAX_REPEAT_TARGET,
  factorLabel,
  modeLabel,
  parseBansaxLabArchive,
  summarizeBansaxTrials,
  type BansaxLabArchive,
  type BansaxModeSummary,
} from './core/bansax-experiment';
import {
  compareBansaxFactorGroups,
  type BansaxComparisonStatus,
  type BansaxFactorComparison,
} from './core/bansax-comparison';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Не знайдено елемент #${id}.`);
  return element as T;
}

const sessionSelect = byId<HTMLSelectElement>('analysis-session');
const refreshButton = byId<HTMLButtonElement>('analysis-refresh');
const statusElement = byId<HTMLElement>('analysis-status');
const sessionContext = byId<HTMLElement>('analysis-session-context');
const modeSummary = byId<HTMLElement>('mode-summary');
const results = byId<HTMLElement>('comparison-results');
const comparisonCount = byId<HTMLElement>('comparison-count');

function formatHz(value: number | null): string {
  return value === null ? '—' : value.toLocaleString('uk-UA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' Гц';
}

function formatSigned(value: number | null, suffix: string, digits: number): string {
  if (value === null) return '—';
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return sign + Math.abs(rounded).toLocaleString('uk-UA', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }) + suffix;
}

function formatCents(value: number | null): string {
  return value === null ? '—' : value.toLocaleString('uk-UA', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }) + ' ¢';
}

function conditionsDescription(snapshot: BansaxModeSummary['conditionsSnapshot']): string {
  if (!snapshot) return 'Умови не зафіксовано (старий запис)';
  const number = (value: number | null, digits = 1) => value === null
    ? '—'
    : value.toLocaleString('uk-UA', { maximumFractionDigits: digits });
  const { geometry, reed, environment } = snapshot;
  return [
    `корпус ${number(geometry.straightBodyLengthMm)} мм`,
    `канал ⌀${number(geometry.boreDiameterMm)} мм`,
    `тростина ${reed.makeModel.trim() || 'не вказана'}`,
    `T ${number(environment.temperatureC)} °C`,
    `RH ${number(environment.humidityPercent)} %`,
  ].join(' · ');
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString('uk-UA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function setStatus(message: string, error = false): void {
  statusElement.textContent = message;
  statusElement.classList.toggle('is-error', error);
}

function clearView(message: string): void {
  sessionSelect.replaceChildren();
  sessionContext.textContent = message;
  modeSummary.replaceChildren(createElement('p', 'lab-empty', message));
  results.replaceChildren(createElement('p', 'lab-empty', message));
  comparisonCount.textContent = '0 порівнянь';
}

function selectedSession(archive: BansaxLabArchive) {
  const id = sessionSelect.value || archive.activeSessionId;
  return archive.sessions.find((session) => session.id === id) ?? archive.sessions[0]!;
}

function sessionLabel(session: BansaxLabArchive['sessions'][number]): string {
  return `${session.title} · ${session.trials.length} повторів`;
}

function renderSessionOptions(archive: BansaxLabArchive, preferredId?: string): void {
  const selectedId = preferredId && archive.sessions.some((session) => session.id === preferredId)
    ? preferredId
    : archive.activeSessionId;
  const options = [...archive.sessions]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((session) => {
      const option = createElement('option');
      option.value = session.id;
      option.textContent = sessionLabel(session);
      option.selected = session.id === selectedId;
      return option;
    });
  sessionSelect.replaceChildren(...options);
}

function evidenceDescription(summary: BansaxModeSummary): string {
  const evidence = summary.evidence;
  const quality = (counts: BansaxModeSummary['evidence']['estimatorStatus']['yin']) =>
    `${counts.stable}/${counts.unstable}/${counts.insufficient}`;

  return [
    `придатна частота ${evidence.frequencyCount}/${summary.repeatCount}`,
    `мікрофон ${evidence.microphoneCaptureCount}/${summary.repeatCount} (без змін ${evidence.microphoneCaptureUneditedCount}, редаг. ${evidence.microphoneCaptureEditedCount})`,
    `без паспорта ${evidence.captureWithoutProvenanceCount}`,
    `знімок умов ${evidence.conditionsSnapshotCount}/${summary.repeatCount}`,
    `кадри YIN/MPM/AC ст./нест./мало ${quality(evidence.estimatorStatus.yin)} · ${quality(evidence.estimatorStatus.mpm)} · ${quality(evidence.estimatorStatus.autocorrelation)}`,
  ].join(' · ');
}

function baselineDescription(summary: BansaxModeSummary | undefined, candidateCount: number): string {
  if (candidateCount > 1) return `Базові серії за різних умов: ${candidateCount}. Для кожної зміни потрібна база з ідентичним snapshot.`;
  if (!summary) return 'Базову групу ще не записано.';
  return `Повтори: ${summary.repeatCount}/${BANSAX_REPEAT_TARGET} · ${evidenceDescription(summary)} · розкид: ${formatCents(summary.repeatSpreadCents)} · незгода оцінювачів: ${formatCents(summary.medianEstimatorSpreadCents)}`;
}

function renderModeSummary(session: BansaxLabArchive['sessions'][number]): void {
  const summaries = summarizeBansaxTrials(session.trials);
  const cards = BANSAX_MODES.map((mode) => {
    const baselines = summaries.filter((summary) => summary.mode === mode && summary.factor === 'baseline');
    const uniqueBaseline = baselines.length === 1 ? baselines[0] : undefined;
    const card = createElement('article', 'analysis-mode-card');
    card.append(createElement('h3', undefined, modeLabel(mode)));
    card.append(createElement('p', 'analysis-mode-value', uniqueBaseline
      ? formatHz(uniqueBaseline.medianHz)
      : '—'));
    card.append(createElement('p', 'analysis-mode-meta', baselineDescription(uniqueBaseline, baselines.length)));
    return card;
  });
  modeSummary.replaceChildren(...cards);
}

const STATUS_LABELS: Record<BansaxComparisonStatus, string> = {
  ready: `Повні групи за придатною частотою · від ${BANSAX_REPEAT_TARGET} на кожен бік`,
  incomplete: 'Недостатньо повторів із придатною частотою',
  'no-baseline': 'Немає бази з ідентичними умовами',
  'ambiguous-baseline': 'Кілька базових груп',
  'no-frequency': 'Немає спільної оцінки частоти',
};

function appendCell(row: HTMLTableRowElement, value: string, className?: string): HTMLTableCellElement {
  const cell = createElement('td', className, value);
  row.append(cell);
  return cell;
}

function comparisonRow(comparison: BansaxFactorComparison): HTMLTableRowElement {
  const row = createElement('tr');
  const factorCell = createElement('td');
  factorCell.append(createElement('span', 'analysis-factor', factorLabel(comparison.factor)));
  factorCell.append(createElement('span', 'analysis-factor-value', comparison.factorValue || 'Значення не уточнено'));
  factorCell.append(createElement('span', 'analysis-factor-conditions', conditionsDescription(comparison.changed.conditionsSnapshot)));
  row.append(factorCell);

  const baseline = comparison.baseline;
  appendCell(row, formatHz(baseline?.medianHz ?? null));
  appendCell(row, formatHz(comparison.changed.medianHz));
  const deltaClass = comparison.deltaHz === null
    ? ''
    : comparison.deltaHz > 0
      ? 'analysis-delta is-higher'
      : comparison.deltaHz < 0
        ? 'analysis-delta is-lower'
        : 'analysis-delta';
  appendCell(row, formatSigned(comparison.deltaHz, ' Гц', 2), deltaClass);
  appendCell(row, formatSigned(comparison.deltaCents, ' ¢', 1), deltaClass);
  appendCell(row, `${baseline?.repeatCount ?? '—'} / ${comparison.changed.repeatCount}`);
  appendCell(row, `${formatCents(baseline?.repeatSpreadCents ?? null)} / ${formatCents(comparison.changed.repeatSpreadCents)}`);
  appendCell(row, `${formatCents(baseline?.medianEstimatorSpreadCents ?? null)} / ${formatCents(comparison.changed.medianEstimatorSpreadCents)}`);

  const evidenceCell = appendCell(row, '', 'analysis-evidence-cell');
  const baselineEvidence = createElement('div', 'analysis-evidence-line');
  baselineEvidence.append(createElement('strong', undefined, 'База'));
  baselineEvidence.append(createElement('span', undefined, baseline
    ? evidenceDescription(baseline)
    : 'Немає однозначної базової групи.'));
  const changedEvidence = createElement('div', 'analysis-evidence-line');
  changedEvidence.append(createElement('strong', undefined, 'Зміна'));
  changedEvidence.append(createElement('span', undefined, evidenceDescription(comparison.changed)));
  evidenceCell.append(baselineEvidence, changedEvidence);

  const statusClass = comparison.status === 'ready'
    ? 'analysis-state is-ready'
    : comparison.status === 'incomplete'
      ? 'analysis-state is-incomplete'
      : comparison.status === 'ambiguous-baseline'
        ? 'analysis-state is-ambiguous'
        : 'analysis-state';
  appendCell(row, STATUS_LABELS[comparison.status], statusClass);
  return row;
}

function pluralComparisons(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  const word = mod100 >= 11 && mod100 <= 14
    ? 'порівнянь'
    : mod10 === 1
      ? 'порівняння'
      : mod10 >= 2 && mod10 <= 4
        ? 'порівняння'
        : 'порівнянь';
  return `${count} ${word}`;
}

function renderComparisons(session: BansaxLabArchive['sessions'][number]): void {
  const comparisons = compareBansaxFactorGroups(session.trials);
  comparisonCount.textContent = pluralComparisons(comparisons.length);
  if (comparisons.length === 0) {
    results.replaceChildren(createElement('p', 'lab-empty',
      'Змінені групи ще не записані. Спочатку додай три повтори базового стану, а потім окремі групи факторів.'));
    return;
  }

  const sections = BANSAX_MODES
    .map((mode) => ({
      mode,
      rows: comparisons.filter((comparison) => comparison.mode === mode),
    }))
    .filter((entry) => entry.rows.length > 0)
    .map(({ mode, rows }) => {
      const section = createElement('section', 'analysis-mode-results');
      section.append(createElement('h3', undefined, modeLabel(mode)));
      const wrap = createElement('div', 'analysis-table-wrap');
      const table = createElement('table', 'analysis-table');
      const head = createElement('thead');
      const heading = createElement('tr');
      for (const label of [
        'Фактор',
        'Медіана бази',
        'Медіана зміни',
        'Δ Гц',
        'Δ ¢',
        'Повтори · база / зміна',
        'Розкид повторів · база / зміна',
        'Незгода оцінювачів · база / зміна',
        'Походження й якість кадрів · база / зміна',
        'Стан',
      ]) {
        heading.append(createElement('th', undefined, label));
      }
      head.append(heading);
      const body = createElement('tbody');
      rows.forEach((comparison) => body.append(comparisonRow(comparison)));
      table.append(head, body);
      wrap.append(table);
      section.append(wrap);
      return section;
    });
  results.replaceChildren(...sections);
}

function render(archive: BansaxLabArchive): void {
  const session = selectedSession(archive);
  renderModeSummary(session);
  renderComparisons(session);
  sessionContext.textContent =
    `${session.title} · створено ${formatDate(session.createdAt)} · оновлено ${formatDate(session.updatedAt)} · ${session.trials.length} повторів`;
  setStatus('Архів завантажено з локального сховища браузера.');
}

let archive: BansaxLabArchive | null = null;

function refreshArchive(): void {
  const preferredId = sessionSelect.value || archive?.activeSessionId;
  try {
    const raw = localStorage.getItem(BANSAX_LAB_STORAGE_KEY);
    if (!raw) {
      archive = null;
      clearView('Локальний архів ще порожній. Відкрий лабораторію Бансакса, створи сесію та збережи повтори.');
      setStatus('Локальних вимірювань не знайдено.');
      return;
    }
    archive = parseBansaxLabArchive(raw);
    renderSessionOptions(archive, preferredId);
    render(archive);
  } catch (error) {
    archive = null;
    clearView('Не вдалося прочитати архів. Відкрий лабораторію та експортуй/перевір JSON.');
    setStatus(error instanceof Error ? error.message : 'Формат локального архіву некоректний.', true);
  }
}

sessionSelect.addEventListener('change', () => {
  if (archive) render(archive);
});
refreshButton.addEventListener('click', refreshArchive);
window.addEventListener('storage', (event) => {
  if (event.key === BANSAX_LAB_STORAGE_KEY) refreshArchive();
});

function registerPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  const workerUrl = new URL('service-worker.js', baseUrl);
  navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname }).catch((error: unknown) => {
    console.warn('Не вдалося зареєструвати офлайн-кеш Natural Tuner.', error);
  });
}

refreshArchive();
registerPwa();
