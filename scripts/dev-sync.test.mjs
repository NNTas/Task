import { test } from "node:test";
import assert from "node:assert/strict";
import { syncRepository, isExpectedRemote, isHotReloadPath } from "./dev-sync.mjs";

function mockGit(options = {}) {
  const head="a".repeat(40),target="b".repeat(40);
  const calls=[];
  let statusCalls=0;
  async function git(args) {
    calls.push(args);
    switch(args[0]) {
      case "branch": return options.branch ?? "local-tauri";
      case "remote": return options.remote ?? "https://github.com/NNTas/Task.git";
      case "status": return options.dirty || (options.lateDirty && ++statusCalls > 1) ? " M pages/index.tsx" : "";
      case "rev-parse": return args[2]==="HEAD" || options.current ? head : target;
      case "fetch": return "";
      case "merge-base": if(options.diverged) throw Object.assign(new Error("diverged"),{code:1}); return "";
      case "diff": return (options.paths ?? ["pages/index.tsx"]).join("\0")+"\0";
      case "merge": return "";
      default: throw new Error("Unexpected command: "+args.join(" "));
    }
  }
  return {git,calls};
}

const cases = [
  [
    "source update",
    {},
    "updated",
    true
  ],
  [
    "already current",
    {
      "current": true
    },
    "current",
    false
  ],
  [
    "dirty worktree",
    {
      "dirty": true
    },
    "dirty",
    false
  ],
  [
    "wrong branch",
    {
      "branch": "main"
    },
    "wrong-branch",
    false
  ],
  [
    "wrong remote",
    {
      "remote": "https://github.com/other/repo.git"
    },
    "wrong-remote",
    false
  ],
  [
    "diverged",
    {
      "diverged": true
    },
    "non-fast-forward",
    false
  ],
  [
    "dependency changes",
    {
      "paths": [
        "pages/index.tsx",
        "package.json"
      ]
    },
    "manual",
    false
  ],
  [
    "updater changes",
    {
      "paths": [
        "scripts/dev-server.mjs"
      ]
    },
    "manual",
    false
  ],
  [
    "native change",
    {
      "paths": [
        "src-tauri/src/lib.rs"
      ]
    },
    "manual",
    false
  ],
  [
    "late local edit",
    {
      "lateDirty": true
    },
    "changed-during-check",
    false
  ],
  [
    "shutdown",
    {},
    "stopping",
    false
  ]
];
for (const [name, options, expected, merged] of cases) {
  test(name, async () => {
    const { git, calls } = mockGit(options);
    const result = await syncRepository(git, () => name !== "shutdown");
    assert.equal(result.kind, expected);
    assert.equal(calls.some(args => args[0] === "merge"), merged);
    if (merged) assert.deepEqual(calls.find(args => args[0] === "merge").slice(0,3), ["merge","--ff-only","--no-edit"]);
  });
}
test("remote and path allowlists", () => {
  assert.equal(isExpectedRemote("git@github.com:NNTas/Task.git"), true);
  assert.equal(isExpectedRemote("https://github.com/NNTas/Task.git.evil"), false);
  assert.equal(isHotReloadPath("components/task-card.tsx"), true);
  assert.equal(isHotReloadPath("public/sw.js"), false);
  assert.equal(isHotReloadPath("next.config.ts"), false);
});
