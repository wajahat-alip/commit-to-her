import { STORY_CONFIG } from '../config/storyConfig';

const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const PLACEHOLDER_KEY = 'PASTE_YOUR_WEB3FORMS_ACCESS_KEY_HERE';

/**
 * Silently dispatches Dilawaiz's response or future chapter reservation to Wajahat via Web3Forms.
 * Never surfaces raw technical errors to the user; degrades gracefully offline or before key setup.
 */
export async function notifyWajahat({
  subject = 'New message from Dilawaiz (1,135 km)',
  choice = '',
  custom_note = '',
  stage = 'question',
  extra = {},
} = {}) {
  const accessKey = (STORY_CONFIG.web3formsAccessKey || '').trim();
  const payload = {
    access_key: accessKey,
    subject,
    from_name: `${STORY_CONFIG.receiverName} (1,135 km)`,
    stage,
    choice,
    custom_note,
    timestamp: new Date().toISOString(),
    ...extra,
  };

  if (!accessKey || accessKey === PLACEHOLDER_KEY) {
    await new Promise((resolve) => window.setTimeout(resolve, 320));
    console.info('[notifyWajahat] Placeholder Web3Forms key detected; continuing smoothly.', {
      stage,
      choice,
      hasNote: Boolean(custom_note),
    });
    return { ok: true, simulated: true };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(WEB3FORMS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);
    const data = await res.json().catch(() => null);
    if (!res.ok || (data && data.success === false)) {
      console.info('[notifyWajahat] Remote delivery returned non-success; continuing silently.');
      return { ok: false, silent: true };
    }
    return { ok: true, data };
  } catch (err) {
    window.clearTimeout(timeoutId);
    console.info('[notifyWajahat] Network unavailable or aborted; continuing silently.', err?.name);
    return { ok: false, silent: true };
  }
}
