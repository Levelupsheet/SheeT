import { authState } from './googleAuth.js';

export function openTransakWidget() {
  if (!authState.walletAddress) {
    alert("Please login first to fund your wallet.");
    return;
  }

  const transak = new window.TransakSDK({
    apiKey: "YOUR_TRANSAK_API_KEY",       // Replace with your real key
    environment: "STAGING",                // Use "PRODUCTION" in production
    defaultCryptoCurrency: "ETH",          // Adjust to your crypto
    walletAddress: authState.walletAddress,
    fiatCurrency: "USD",
    email: authState.user.email,
    redirectURL: window.location.href,    // Optional redirect after purchase
  });

  transak.init();

  transak.on(transak.EVENTS.TRANSAK_ORDER_SUCCESSFUL, (orderData) => {
    console.log("🎉 Order successful:", orderData);
    transak.close();
  });

  transak.on(transak.EVENTS.TRANSAK_WIDGET_CLOSE, () => {
    console.log("Widget closed");
  });
}
