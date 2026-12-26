/** The WhatsApp chat URL (R4), in one place for the buttons and the structured data. */
import { copy } from '../content/copy.ts';

/** The only place the wa.me URL is built. */
export const WHATSAPP_URL = `https://wa.me/${copy.whatsapp.number}?text=${encodeURIComponent(copy.whatsapp.message)}`;
