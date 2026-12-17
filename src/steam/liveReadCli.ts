import { readSelectedApp } from './services/readSelectedApp.js';

void readSelectedApp(process.argv[2])
  .then((result) => {
    console.log(JSON.stringify(result, null, 2));
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Steam read failed');
    process.exitCode = 1;
  });
