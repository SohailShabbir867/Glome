import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Locate and load .env from any likely path (preferring server/.env over repo root .env)
const candidatePaths = Array.from(
  new Set([
    path.resolve(process.cwd(), 'server', '.env'),
    path.resolve(__dirname, '.env'),
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '..', '.env'),
    path.resolve(__dirname, '../.env'),
  ]),
);

let loadedFrom = null;
for (const envPath of candidatePaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    if (!loadedFrom) loadedFrom = envPath;
  }
}
dotenv.config();

// Ensure minimal diagnostic environment values exist so mailer validation succeeds
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
process.env.ALLOW_SIMULATED_EMAIL = process.env.ALLOW_SIMULATED_EMAIL || 'true';
process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
process.env.APP_URL = process.env.APP_URL || 'http://localhost:5173';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/glome';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'diagnostic_mode_placeholder_secret_32_chars_long';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'diagnostic_mode_placeholder_secret_32_chars_long';

const useEthereal = process.argv.includes('--ethereal');
const args = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const target = args[0] || process.env.SMTP_USER;

const { verifyConnection, sendMail, getFromAddress, getReplyToAddress } = await import('./src/services/email/mailer.js');
const nodemailer = (await import('nodemailer')).default;

if (!target && !useEthereal) {
  console.log('Usage: node test-email.js <recipient-email> [--ethereal]');
  console.log('Example: node test-email.js myemail@gmail.com');
  process.exit(1);
}

console.log('=== Glome SMTP Diagnostic Tool ===');
console.log(`Loaded .env from : ${loadedFrom || '(none found - using process.env)'}`);
console.log(`Target Recipient : ${target || '(ethereal test account)'}`);
console.log(`SMTP_HOST        : ${process.env.SMTP_HOST || '(auto gmail)'}`);
console.log(`SMTP_PORT        : ${process.env.SMTP_PORT || '587'}`);
console.log(`SMTP_USER        : ${process.env.SMTP_USER || '(empty)'}`);
console.log(`SMTP_PASS        : ${process.env.SMTP_PASS ? '****** (configured, length: ' + process.env.SMTP_PASS.replace(/\s+/g, '').length + ' chars)' : '(empty)'}`);
console.log(`EMAIL_FROM       : ${process.env.EMAIL_FROM || '(default)'}`);
console.log(`Resolved From    : ${getFromAddress() || '(none)'}`);
console.log(`Resolved ReplyTo : ${getReplyToAddress() || '(none)'}`);
console.log('-----------------------------------');

if (useEthereal) {
  console.log('Creating Ethereal test SMTP account...');
  const testAccount = await nodemailer.createTestAccount();
  const ethTransport = nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: { user: testAccount.user, pass: testAccount.pass },
  });
  await ethTransport.verify();
  const recipient = target || testAccount.user;
  const info = await ethTransport.sendMail({
    from: getFromAddress() || process.env.EMAIL_FROM || testAccount.user,
    replyTo: getReplyToAddress(),
    to: recipient,
    subject: 'Glome - Ethereal SMTP Verification Test',
    text: 'Hello! Your Glome Nodemailer + Ethereal SMTP test succeeded.',
    html: '<p><strong>Glome</strong> Nodemailer + Ethereal SMTP test succeeded.</p>',
  });
  console.log(`Ethereal send OK: messageId=${info.messageId}`);
  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) console.log(`Preview URL: ${previewUrl}`);
  process.exit(0);
}

console.log('Verifying SMTP connection...');

const verify = await verifyConnection();
if (!verify.ok) {
  console.error('\n❌ SMTP Verification FAILED!');
  console.error(`Error details: ${verify.error}`);
  console.error('\nCommon Google App Password issues:');
  console.error('1. Make sure 2-Step Verification is turned ON for your Google Account.');
  console.error('2. Generate a 16-character App Password at: https://myaccount.google.com/apppasswords');
  console.error('3. In your .env file, specify:');
  console.error('   SMTP_HOST=smtp.gmail.com');
  console.error('   SMTP_PORT=587');
  console.error('   SMTP_USER=your_full_email@gmail.com');
  console.error('   SMTP_PASS=your16charpassword');
  process.exit(1);
}

console.log('✅ SMTP connection successfully authenticated with Google!');
console.log('Sending test transactional email...');

const sendResult = await sendMail({
  to: target,
  subject: 'Glome - Test Transactional Email',
  text: 'Hello! Your Glome SMTP email configuration is working perfectly.',
  html: `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; rounded: 12px;">
      <h2 style="color: #0b3b2c; margin-top: 0;">Glome Email Verification Test</h2>
      <p>Congratulations! Your transactional mail configuration is live and verified.</p>
      <p>Registration verification links, password resets, order confirmations, and notifications will now deliver directly to your customers' inboxes.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
      <p style="font-size: 12px; color: #6b7280;">Sent via Glome E-Commerce Platform.</p>
    </div>
  `,
  type: 'system_test',
});

if (sendResult.ok) {
  console.log(`\n🎉 SUCCESS! Test email has been sent to ${target}. Please check your inbox (and spam/junk folder).`);
  process.exit(0);
} else {
  console.error(`\n❌ Failed to send email: ${sendResult.error}`);
  process.exit(1);
}
