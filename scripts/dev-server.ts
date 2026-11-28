console.error('A standalone backend cannot supply Forge authentication, SQL, Graph or LLM. Use forge tunnel with the installed development app. See docs/DEV_SETUP.md.');
process.exitCode = 1;
