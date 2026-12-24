/**
 * User-facing explanation for common getUserMedia startup failures.
 *
 * DOMException messages are browser- and locale-dependent. Prefer the stable
 * exception name for the three failures that have distinct user actions.
 */
export function microphoneStartErrorMessage(error: unknown): string {
  const name =
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    typeof error.name === 'string'
      ? error.name
      : '';

  switch (name) {
    case 'NotAllowedError':
      return 'Доступ до мікрофона заборонено. Дозволь його для цієї сторінки в налаштуваннях браузера й спробуй ще раз.';
    case 'NotFoundError':
      return 'Не знайдено доступного мікрофона. Під’єднай його або перевір налаштування пристроїв і спробуй ще раз.';
    case 'NotReadableError':
      return 'Мікрофон недоступний: можливо, його використовує інша програма. Закрий її й спробуй ще раз.';
  }

  const message =
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
      ? error.message.trim()
      : '';

  return message || 'Не вдалося запустити мікрофон.';
}
