/** Send an email through Resend (RESEND_API_KEY in Vercel). Returns an error message, or null when sent. */
export async function sendMail(to: string, subject: string, html: string): Promise<string | null> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return "Email is not set up (RESEND_API_KEY missing in Vercel).";
  const from = process.env.MAIL_FROM || "Pinnacle Office <onboarding@resend.dev>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    if (!res.ok) return `Email service error ${res.status}: ${(await res.text()).slice(0, 200)}`;
    return null;
  } catch {
    return "Could not reach the email service.";
  }
}
