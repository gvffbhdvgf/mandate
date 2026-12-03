declare module "@paystack/inline-js" {
  type PaystackTransaction = { reference: string; id?: string | number; message?: string };
  type PaystackPopupError = { message: string };
  type PaystackCallbacks = {
    onSuccess?: (transaction: PaystackTransaction) => void;
    onCancel?: () => void;
    onError?: (error: PaystackPopupError) => void;
    onLoad?: (response: { id: string | number; accessCode: string }) => void;
  };

  export default class Paystack {
    resumeTransaction(accessCode: string, callbacks?: PaystackCallbacks): unknown;
  }
}
