// How to reach the organiser: only what is filled in in the settings.
import { whatsappLink } from '../../../shared/text.ts';
import type { EventConfig } from '../../../shared/model.ts';

export function Contact({ config, label }: { config: EventConfig; label: string }) {
  const { contactName, contactPhone, contactEmail } = config;
  const chat = whatsappLink(contactPhone, '');
  return (
    <>
      {(contactName || chat || contactEmail) && <span>{label}{contactName && `: ${contactName}`}</span>}
      {chat && <a href={chat}>WhatsApp</a>}
      {contactEmail && <a href={`mailto:${contactEmail}`}>{contactEmail}</a>}
    </>
  );
}
