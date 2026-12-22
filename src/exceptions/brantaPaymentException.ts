export enum BrantaPaymentExceptionReason {
  CryptoUnavailable = 'crypto_unavailable',
  /** The API key was issued for a different environment than the one the SDK is set to. Nothing was sent. */
  ApiKeyWrongEnvironment = 'api_key_wrong_environment',
}

export class BrantaPaymentException extends Error {
  readonly reason?: BrantaPaymentExceptionReason;

  constructor(message: string, reason?: BrantaPaymentExceptionReason) {
    super(message);
    this.name = 'BrantaPaymentException';
    this.reason = reason;
    Object.setPrototypeOf(this, BrantaPaymentException.prototype);
  }
}
