// Parcel replaces `process.env.<NAME>` with a literal at build time. The app has no Node types,
// so only the variables the source reads are declared here.
declare const process: { env: { LAQTA_CHANNEL?: string } };
