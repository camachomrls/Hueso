export interface PasswordResetEmailParams {
  toEmail: string;
  displayName: string;
  resetUrl: string;
  token: string;
  expiresInMinutes: number;
}

export interface EmailSender {
  sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<void>;
}
