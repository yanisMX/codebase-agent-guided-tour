import { main } from "./main";

main({ argv: process.argv.slice(2), env: process.env, print: (text) => console.log(text) }).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    // Name only: an error object from an SDK can carry request details.
    console.error(`Evaluation crashed: ${error instanceof Error ? error.name : "unknown error"}`);
    process.exitCode = 1;
  },
);
