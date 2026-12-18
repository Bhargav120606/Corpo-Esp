"""Train every neural component: ``python -m agents.dl.train --all`` (or ``--only intent``)."""

from __future__ import annotations

import argparse
import json
import sys

from agents.store import get_store


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Train Mystery Spy neural models")
    ap.add_argument("--only", choices=["intent", "mail", "mailgen", "difficulty"], default="")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args(argv)
    todo = [args.only] if args.only else ["intent", "mail", "mailgen", "difficulty"]
    ok = True
    for name in todo:
        if name == "intent":
            from agents.dl.intent import train_intent
            m = train_intent(seed=args.seed)
        elif name == "mail":
            from agents.dl.mail_cnn import train_mail
            m = train_mail(seed=args.seed)
        elif name == "mailgen":
            from agents.dl.mailgen import train_mailgen
            m = train_mailgen(seed=args.seed)
        else:
            from agents.dl.difficulty import train_difficulty
            m = train_difficulty(seed=args.seed)
        print(name, json.dumps(m, indent=2))
        ok &= bool(m.get("beats_baseline", m.get("passed", True)))
        get_store().save_model_run(name, f"seed{args.seed}", m)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
