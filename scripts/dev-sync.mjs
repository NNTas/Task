// Safe, development-only fast-forward synchronization for NNTas/Task.
const BRANCH = "local-tauri";
const TRACKING_REF = "refs/remotes/origin/local-tauri";

function isExpectedRemote(value) {
  return /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)nntas\/task(?:\.git)?\/?$/i.test(value.trim());
}

function isHotReloadPath(path) {
  return /^(?:pages|components|lib|styles|hooks)\/(?:[^/]+\/)*[^/]+\.(?:tsx?|jsx?|css)$/i.test(path)
    || /^public\/(?:[^/]+\/)*[^/]+\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?)$/i.test(path)
    || path==="README.md";
}

export async function syncRepository(git, canApply = () => true) {
  if ((await git(["branch","--show-current"])).trim() !== BRANCH)
    return {kind:"wrong-branch"};
  if (!isExpectedRemote(await git(["remote","get-url","origin"])))
    return {kind:"wrong-remote"};
  const dirty = async () => Boolean((await git(["status","--porcelain=v1","--untracked-files=normal"])).trim());
  if (await dirty()) return {kind:"dirty"};
  const head = (await git(["rev-parse","--verify","HEAD"])).trim();
  await git(["fetch","--no-tags","--no-recurse-submodules","origin",`refs/heads/${BRANCH}:${TRACKING_REF}`]);
  const target = (await git(["rev-parse","--verify",TRACKING_REF])).trim();
  if (head === target) return {kind:"current"};
  if (!/^[0-9a-f]{40,64}$/.test(head) || !/^[0-9a-f]{40,64}$/.test(target))
    throw new Error("Unexpected Git object ID");
  try {
    await git(["merge-base","--is-ancestor",head,target]);
  } catch (error) {
    if (error.code === 1) return {kind:"non-fast-forward"};
    throw error;
  }
  const paths = (await git(["diff","--name-only","--no-renames","-z",head,target,"--"])).split("\0").filter(Boolean);
  const blocked = paths.filter(path => !isHotReloadPath(path));
  if (blocked.length) return {kind:"manual",target,paths:blocked};
  if (!canApply()) return {kind:"stopping"};
  if ((await git(["branch","--show-current"])).trim() !== BRANCH ||
      (await git(["rev-parse","--verify","HEAD"])).trim() !== head ||
      !isExpectedRemote(await git(["remote","get-url","origin"])) ||
      await dirty()) return {kind:"changed-during-check"};
  if (!canApply()) return {kind:"stopping"};
  await git(["merge","--ff-only","--no-edit",target]);
  return {kind:"updated",target,paths};
}

export { isExpectedRemote, isHotReloadPath };
