"""Claude Code SessionStart hook for the pinned TokenEconomizer bundle. economizer.mjs copies it into the bundle.

    python -I -X utf8 economizer_hook.py inject|learn [setting=value ...]

inject  answers with the facts already learned for this repository. Nothing else, so the session start is short.
learn   runs as an async hook: reads the logs of earlier sessions that have gone quiet and learns from them.

Upstream learns in a process it detaches at SessionEnd. Claude Code gives a plugin's SessionEnd hook 1.5 s, which
Windows can use up before Python has loaded. Detaching there can also go through PowerShell and WMI, with the whole
environment written to a file on the way. So nothing here is detached.
"""
import json
import os
import sys

QUIET_S = 3600   # a session with no SessionEnd is over once its log has been still this long


def main(argv):
    mode, settings = argv[0], argv[1:]
    env = os.environ
    # Grok loads plugins from ~/.claude/plugins too. This bundle is for Claude Code.
    if env.get("GROK_SESSION_ID") or env.get("GROK_HOOK_EVENT"):
        print("{}")
        return 0
    # The environment outranks every settings file upstream, so a damaged or per-repository file cannot turn on
    # model calls or settings writes.
    for setting in settings:
        name, value = setting.split("=", 1)
        env["TE_" + name.upper()] = value
    env["TE_PLUGIN_ROOT"] = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.umask(0o077)
    sys.path.insert(0, os.path.join(env["TE_PLUGIN_ROOT"], "lib"))
    from tokeneconomizer.plugin import hook
    from tokeneconomizer.plugin.context import LiveContext
    LiveContext.spawn = lambda self, argv, log_name: False
    if mode == "inject":
        return hook.main(["--host", "claude"])
    try:
        learn(json.loads(sys.stdin.buffer.read().decode("utf-8")), env, LiveContext)
    except Exception:
        hook._record_error(env)
    print("{}")
    return 0


def learn(payload, env, context):
    from tokeneconomizer.plugin import fold, hosts
    host = hosts.detect(payload, env, hint="claude")
    ctx = context.build(host, host.cwd(payload, env), env, settle=False)
    if not ctx.config.enabled:
        return
    for session in fold.pending_sessions(ctx, exclude=(host.session_id(payload),), stale_s=QUIET_S):
        fold.fold_session(ctx, session)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
