import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it("actual Pi file loader imports installable TypeScript in an isolated Node process", () => {
  // Jiti creates a second transformed module graph. Keep the real host loader in
  // its own process, like Pi CLI, rather than mixing its source maps with Vitest.
  const script = `
    import {mkdtempSync,rmSync} from 'node:fs';
    import {tmpdir} from 'node:os';
    import {resolve,join} from 'node:path';
    import {DefaultResourceLoader,SettingsManager} from '@earendil-works/pi-coding-agent';
    const dir=mkdtempSync(join(tmpdir(),'pi-a2ui-file-'));
    try {
      const loader=new DefaultResourceLoader({cwd:dir,agentDir:dir,settingsManager:SettingsManager.inMemory({}),noExtensions:true,noSkills:true,noPromptTemplates:true,noThemes:true,additionalExtensionPaths:[resolve('src/index.ts')]});
      await loader.reload();const result=loader.getExtensions();
      if(result.errors.length||result.extensions.length!==1)throw new Error(JSON.stringify(result.errors));
      console.log('file-loader-pass');
    }finally{rmSync(dir,{recursive:true,force:true});}
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
    timeout: 30_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain("file-loader-pass");
}, 30_000);
