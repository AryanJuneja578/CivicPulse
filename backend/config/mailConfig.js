const nodemailer = require("nodemailer");

const REQUIRED_BREVO_ENV = [
  "BREVO_HOST",
  "BREVO_PORT",
  "BREVO_USER",
  "BREVO_PASS",
  "BREVO_FROM_EMAIL",
  "BREVO_FROM_NAME",
];

const getMissingBrevoEnv = () =>
  REQUIRED_BREVO_ENV.filter((key) => !process.env[key]?.trim());

const isEmailConfigured = () => getMissingBrevoEnv().length === 0;

const createTransporter = () => {
  const missing = getMissingBrevoEnv();

  if (missing.length > 0) {
    const error = new Error(
      `Brevo email setup missing: ${missing.join(
        ", "
      )}. Add these in backend/.env and Render Environment Variables.`
    );
    error.code = "EMAIL_NOT_CONFIGURED";
    throw error;
  }

  return nodemailer.createTransport({
    host: process.env.BREVO_HOST,
    port: Number(process.env.BREVO_PORT),
    secure: Number(process.env.BREVO_PORT) === 465,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: process.env.BREVO_USER,
      pass: process.env.BREVO_PASS,
    },
  });
};

module.exports = createTransporter;
module.exports.isEmailConfigured = isEmailConfigured;
module.exports.getMissingBrevoEnv = getMissingBrevoEnv;