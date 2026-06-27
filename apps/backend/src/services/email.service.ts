import * as fs from 'fs';
import nodemailer from 'nodemailer';
import * as path from 'path';
import {
  EmailOptions,
  InvitationEmailData,
  VerificationEmailData,
} from '../interfaces';
import { AppError } from '../utils/error';

class EmailService {
  private transporter!: nodemailer.Transporter;

  constructor() {
    this.createTransporter();
  }

  private createTransporter() {
    const host = process.env['EMAIL_HOST'];
    const port = parseInt(process.env['EMAIL_PORT'] || '587');
    const secure = process.env['EMAIL_SECURE'] === 'true';
    const user = process.env['EMAIL_USER'];
    const pass = process.env['EMAIL_PASSWORD'];

    if (!host || !user || !pass) {
      throw new AppError(
        new Error('Email configuration is missing in environment variables'),
        500
      );
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user,
        pass,
      },
    });
  }

  async sendEmail(options: EmailOptions): Promise<void> {
    try {
      const mailOptions = {
        from: process.env['EMAIL_FROM'],
        ...options,
      };

      await this.transporter.sendMail(mailOptions);
    } catch (error) {
      throw new AppError(new Error(`Failed to send email: ${error}`), 500);
    }
  }

  async sendInvitationEmail(
    email: string,
    data: InvitationEmailData
  ): Promise<void> {
    const { challengeTitle, organizerName, invitationCode } = data;

    const subject = `You're invited to join "${challengeTitle}" challenge!`;

    const logoPath = this.getLogoPath();
    const hasLogo = logoPath !== null;

    const html = this.createInvitationEmailTemplate(
      {
        challengeTitle,
        organizerName,
        invitationCode,
      },
      hasLogo
    );

    const text = `
You're invited to join an exciting Health Bingo Challenge!

Hello!

${organizerName} has invited you to join the "${challengeTitle}" challenge.

Your Invitation Code: ${invitationCode}

Use this code to join the challenge and start playing!

Next steps:
1. Download the Health Bingo app from the App Store or Google Play
2. Tap Join a Challenge
3. Enter your code: ${invitationCode}
4. Let the healthy fun begin!

This is an automated message. Please do not reply.
    `.trim();

    const attachments = logoPath
      ? [
        {
          filename: 'logo.png',
          path: logoPath,
          cid: 'logo',
        },
      ]
      : [];

    await this.sendEmail({
      to: email,
      subject,
      html,
      text,
      attachments,
    });
  }

  private getLogoPath(): string | null {
    try {
      const possiblePaths = [
        path.join(process.cwd(), 'assets', 'Logo Main@2x.png'),
        path.join(process.cwd(), 'dist', 'assets', 'Logo Main@2x.png'),
        path.join(__dirname, '..', '..', 'assets', 'Logo Main@2x.png'),
        path.join(__dirname, '..', 'assets', 'Logo Main@2x.png'),
      ];

      for (const logoPath of possiblePaths) {
        if (fs.existsSync(logoPath)) {
          return logoPath;
        }
      }
      return null;
    } catch (error) {
      console.error('Failed to find logo image:', error);
      return null;
    }
  }

  private createInvitationEmailTemplate(
    data: InvitationEmailData,
    hasLogo: boolean
  ): string {
    const { challengeTitle, organizerName, invitationCode } = data;
    const logoImg = hasLogo
      ? '<img src="cid:logo" alt="Health Bingo" style="max-width: 250px; height: auto;" />'
      : '<div class="logo"><span class="logo-health">HEALTH</span> <span class="logo-bingo">BINGO</span></div>';

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Challenge Invitation</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .header { background-color: #ffffff; padding: 20px 0px 20px 0px; text-align: center; border-bottom: 1px solid #e5e7eb; }
        .logo { font-size: 32px; font-weight: bold; margin-bottom: 15px; }
        .logo-health { color: #03264F; }
        .logo-bingo { color: #1976D2; }
        .header-message { color: #333333; font-size: 18px; font-weight: bold; margin-top: 0px !important; }
        .content { background-color: #ffffff; padding: 30px 20px; }
        .greeting { text-align: center; font-size: 24px; font-weight: bold; margin-bottom: 20px; }
        .invitation-details { text-align: center; color: #666; margin-bottom: 30px; }
        .code-container { border: 2px dashed #1976D2; padding: 25px; margin: 25px 0; text-align: center; }
        .code-label { color: #666; font-size: 14px; margin-bottom: 10px; }
        .code { font-size: 32px; font-weight: bold; color: #1976D2; letter-spacing: 4px; }
        .cta { text-align: center; color: #666; margin: 20px 0; }
        .next-steps { margin-top: 40px; }
        .next-steps-title { font-weight: bold; font-size: 16px; margin-bottom: 15px; }
        .next-steps ol { padding-left: 20px; }
        .next-steps li { margin-bottom: 10px; color: #333; }
        .next-steps strong { color: #1976D2; }
        .footer { margin-top: 30px; font-size: 12px; color: #666; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        ${logoImg}
        <div class="header-message">You're invited to join an exciting Health Bingo Challenge!</div>
    </div>
    <div class="content">
        <div class="greeting">Hello!</div>
        <div class="invitation-details">
            <strong>${organizerName}</strong> has invited you to join the <strong>"${challengeTitle}"</strong> challenge.
        </div>
        <div class="code-container">
            <div class="code-label">Your Invitation Code:</div>
            <div class="code">${invitationCode}</div>
        </div>
        <div class="cta">Use this code to join the challenge and start playing!</div>
        <div class="next-steps">
            <div class="next-steps-title">Next steps:</div>
            <ol>
                <li>Download the <strong>Health Bingo</strong> app from the App Store or Google Play</li>
                <li>Tap <strong>Join a Challenge</strong></li>
                <li>Enter your code: <strong>${invitationCode}</strong></li>
                <li>Let the healthy fun begin!</li>
            </ol>
        </div>
        <div class="footer">This is an automated message. Please do not reply.</div>
    </div>
</body>
</html>
    `.trim();
  }

  async sendVerificationEmail(
    email: string,
    data: VerificationEmailData
  ): Promise<void> {
    const { code, type, userName } = data;

    const subject =
      type === 'password_reset' ? 'Reset Your Password' : 'Verify Your Account';

    const templateData: VerificationEmailData = {
      code,
      type,
      ...(userName && { userName }),
    };

    const logoPath = this.getLogoPath();
    const hasLogo = logoPath !== null;

    const html = this.createVerificationEmailTemplate(templateData, hasLogo);
    const text = this.createVerificationEmailText(templateData);

    const attachments = logoPath
      ? [
        {
          filename: 'logo.png',
          path: logoPath,
          cid: 'logo',
        },
      ]
      : [];

    await this.sendEmail({
      to: email,
      subject,
      html,
      text,
      attachments,
    });
  }

  private createVerificationEmailTemplate(
    data: VerificationEmailData,
    hasLogo: boolean
  ): string {
    const { code, type, userName } = data;
    const isPasswordReset = type === 'password_reset';
    const greeting = userName ? `Hello ${userName}!` : 'Hello!';
    const headerMessage = isPasswordReset
      ? 'Reset Your Password'
      : 'Verify Your Account';
    const mainMessage = isPasswordReset
      ? 'You requested to reset your password. Use the verification code below to proceed:'
      : 'Thank you for signing up! Use the verification code below to activate your account:';
    const actionText = isPasswordReset
      ? 'Enter this code in the app to reset your password.'
      : 'Enter this code in the app to verify your email address.';

    const logoImg = hasLogo
      ? '<img src="cid:logo" alt="Health Bingo" style="max-width: 250px; height: auto;" />'
      : '<div class="logo"><span class="logo-health">HEALTH</span> <span class="logo-bingo">BINGO</span></div>';

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>${isPasswordReset ? 'Reset Password' : 'Verify Account'}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .header { background-color: #ffffff; padding: 20px 0px 20px 0px; text-align: center; border-bottom: 1px solid #e5e7eb; }
        .logo { font-size: 32px; font-weight: bold; margin-bottom: 15px; }
        .logo-health { color: #03264F; }
        .logo-bingo { color: #1976D2; }
        .header-message { color: #333333; font-size: 18px; font-weight: bold; margin-top: 10px; }
        .content { background-color: #ffffff; padding: 30px 20px; }
        .greeting { text-align: center; font-size: 24px; font-weight: bold; margin-bottom: 20px; }
        .message { text-align: center; color: #666; margin-bottom: 30px; }
        .code-container { border: 2px dashed #1976D2; padding: 25px; margin: 25px 0; text-align: center; }
        .code-label { color: #666; font-size: 14px; margin-bottom: 10px; }
        .code { font-size: 32px; font-weight: bold; color: #1976D2; letter-spacing: 4px; }
        .action-text { text-align: center; color: #666; margin: 20px 0; }
        .expiry { text-align: center; color: #999; font-size: 14px; margin-top: 20px; }
        .footer { margin-top: 30px; font-size: 12px; color: #666; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        ${logoImg}
        <div class="header-message">${headerMessage}</div>
    </div>
    <div class="content">
        <div class="greeting">${greeting}</div>
        <div class="message">${mainMessage}</div>
        <div class="code-container">
            <div class="code-label">Your Verification Code:</div>
            <div class="code">${code}</div>
        </div>
        <div class="action-text">${actionText}</div>
        <div class="expiry">This code expires in 15 minutes.</div>
        <div class="footer">This is an automated message. Please do not reply.</div>
    </div>
</body>
</html>
    `.trim();
  }

  private createVerificationEmailText(data: VerificationEmailData): string {
    const { code, type, userName } = data;
    const isPasswordReset = type === 'password_reset';
    const greeting = userName ? `Hello ${userName},` : 'Hello,';
    const mainMessage = isPasswordReset
      ? 'You requested to reset your password. Use the verification code below to proceed:'
      : 'Thank you for signing up! Use the verification code below to activate your account:';
    const actionText = isPasswordReset
      ? 'Enter this code in the app to reset your password.'
      : 'Enter this code in the app to verify your email address.';

    return `
${greeting}

${mainMessage}

Verification Code: ${code}

${actionText}

This code will expire in 15 minutes. If you didn't request this code, please ignore this email.

${isPasswordReset ? 'Stay secure!' : 'Welcome aboard!'}

This is an automated message. Please do not reply to this email.
    `.trim();
  }

  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      return true;
    } catch (error) {
      console.error('Email service connection failed:', error);
      return false;
    }
  }
}

export const emailService = new EmailService();
