/** The web demo runs the bridge in mock mode only: there is no UDP link to a Pi in a browser. */
export default {
  createSocket(): never {
    throw new Error("UDP is not available in the browser web demo (mock mode only)");
  },
};
