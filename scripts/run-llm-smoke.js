console.error('This command cannot invoke Forge LLM outside an authenticated Forge runtime. Use Administration > Check live integrations, then run discovery on an actual Jira work request. Offline fixture tests are npm run eval:run.');
process.exitCode = 1;
