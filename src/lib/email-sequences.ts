import { sendOrThrow } from "./email";

const BASE_URL = process.env.NEXTAUTH_URL || "https://doppelwriter.com";

interface SequenceEmail {
  key: string;
  dayOffset: number;
  subject: string;
  html: (name?: string, email?: string) => string;
  /** Only send if this condition is met. Return true to send. */
  condition?: (user: { used: number; hasProfile: boolean }) => boolean;
}

export const SEQUENCES: SequenceEmail[] = [
  {
    key: "day1_welcome",
    dayOffset: 1,
    subject: "Here's what you can do with DoppelWriter",
    html: (name, email) => wrap(`
      <h1 style="font-size: 22px; color: #1a1a1a;">Hey${name ? ` ${name}` : ""}, welcome aboard</h1>
      <p style="color: #444; line-height: 1.6;">Here are 3 things to try today:</p>
      <ol style="color: #444; line-height: 1.8;">
        <li><a href="${BASE_URL}/write" style="color: #d97706;">Write like Hemingway</a> — short, punchy, iconic</li>
        <li><a href="${BASE_URL}/write" style="color: #d97706;">Try Paul Graham's voice</a> — clear thinking, startup wisdom</li>
        <li><a href="${BASE_URL}/write" style="color: #d97706;">Channel Obama</a> — soaring rhetoric, measured cadence</li>
      </ol>
      <p style="color: #444;">Just pick a voice and paste any draft. Watch the magic.</p>
    `, email),
  },
  {
    key: "day3_voice",
    dayOffset: 3,
    subject: "Your voice is waiting",
    html: (name, email) => wrap(`
      <h1 style="font-size: 22px; color: #1a1a1a;">Clone your own voice</h1>
      <p style="color: #444; line-height: 1.6;">
        ${name ? `${name}, t` : "T"}he famous voices are fun — but the real power is writing in <em>your</em> voice.
      </p>
      <p style="color: #444; line-height: 1.6;">
        Upload 3-5 writing samples (emails, essays, anything) and DoppelWriter builds a voice profile that sounds like you.
      </p>
      <a href="${BASE_URL}/create/personal" style="display: inline-block; background: #d97706; color: white; padding: 12px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; margin: 20px 0;">
        Create Your Voice
      </a>
    `, email),
    condition: (user) => !user.hasProfile,
  },
  {
    key: "day5_scarcity",
    dayOffset: 5,
    subject: "You have used most of this month's free edits",
    html: (name, email) => wrap(`
      <h1 style="font-size: 22px; color: #1a1a1a;">You're almost out</h1>
      <p style="color: #444; line-height: 1.6;">
        ${name ? `${name}, y` : "Y"}ou've used at least 18 of this month's free edits. DoppelWriter is free: your count resets on the 1st of next month.
      </p>
      <a href="${BASE_URL}/write" style="display: inline-block; background: #d97706; color: white; padding: 12px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; margin: 20px 0;">
        Open the editor
      </a>
    `, email),
    // S2: sent only when the copy is true (18 or more edits used this month).
    condition: (user) => user.used >= 18,
  },
  // day7_discount (a 50% off Pro offer) removed: DoppelWriter has no paid plan (CONTROL NO-PAID-TIERS-2).
];

function wrap(body: string, email?: string): string {
  const unsubscribeUrl = `${BASE_URL}/unsubscribe${email ? `?email=${encodeURIComponent(email)}` : ""}`;
  return `
    <div style="font-family: Georgia, serif; max-width: 500px; margin: 0 auto; padding: 40px 20px;">
      ${body}
      <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;" />
      <p style="color: #aaa; font-size: 11px;">
        DoppelWriter &middot; <a href="${BASE_URL}" style="color: #aaa;">doppelwriter.com</a>
      </p>
      <p style="color: #aaa; font-size: 11px;">
        <a href="${unsubscribeUrl}" style="color: #aaa;">Unsubscribe</a>
      </p>
    </div>
  `;
}

export async function sendSequenceEmail(
  email: string,
  sequence: SequenceEmail,
  name?: string
): Promise<void> {
  await sendOrThrow({
    from: "DoppelWriter <info@doppelwriter.com>",
    to: email,
    subject: sequence.subject,
    html: sequence.html(name, email),
  }, `sequence:${sequence.key}`);
}
