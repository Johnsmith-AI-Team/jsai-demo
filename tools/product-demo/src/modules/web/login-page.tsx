"use client";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button, Input } from "@ai-live/ui";
import { ArrowRight, Check, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { DesignBrand, designAsset } from "../../shared/components/design-brand";
import { LanguageTheme } from "../../shared/components/language-theme";
import {useAccess} from "../../shared/scenario/admin-access-store";
import { startDemoSession } from "../../shared/components/frame-context";
import { useScenario } from "../../shared/scenario/scenario-context";
import {
  boardIssues,
  clock,
  exampleEmail,
  examplePassword,
  makeChallenge,
  maskEmail,
  normalizeEmail,
  signupPasswordError,
  startingStep,
  validEmail,
  verifyCode,
  type AuthFlow,
  type AuthStep,
  type Challenge,
} from "./auth-model";

const loginMethods = ["password", "mail"] as const;
const isLoginMethod = (step: AuthStep) => step === "password" || step === "mail";

function AuthLink({
  label,
  onClick,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="auth-link"
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function BrandLayout({
  children,
  intro = false,
  beforeLanguageChange,
  languageBusy,
}: {
  children: ReactNode;
  intro?: boolean;
  beforeLanguageChange: (locale: string) => void;
  languageBusy: boolean;
}) {
  const t = useTranslations("design");
  const locale = useLocale();
  const stage = useRef<HTMLDivElement>(null);
  const [introFinished, setIntroFinished] = useState(false);
  useEffect(() => {
    if (!intro || !stage.current) return;
    let mounted = true;
    // 等本次实际播放的入场动画结束；之后跨过手机断点也不会再触发它们。
    const opening = stage.current.getAnimations({ subtree: true }).filter(
      a => a instanceof CSSAnimation && a.effect?.getTiming().iterations === 1,
    );
    void Promise.allSettled(opening.map(a => a.finished)).then(() => {
      if (mounted) setIntroFinished(true);
    });
    return () => { mounted = false; };
  }, [intro]);
  return (
    <div ref={stage} className="auth-stage" data-intro={(intro && !introFinished) || undefined}>
      <div className="auth-shell">
        <header className="auth-header">
          <div className="auth-logo">
            <DesignBrand icon={locale === "en-US"} />
            {locale === "en-US" && (
              <span className="brand-en" aria-hidden="true">{t("brand")}</span>
            )}
          </div>
          <LanguageTheme
            beforeLanguageChange={beforeLanguageChange}
            languageBusy={languageBusy}
          />
        </header>
        <div className="auth-story">
          <div className="auth-ambient" aria-hidden="true" />
          <div className="auth-orbits" aria-hidden="true">
            <span className="auth-orbit-outer" />
            <span className="auth-orbit-inner" />
            <span className="auth-orbit-glint" />
          </div>
          <p>{t("kicker")}</p>
          <h2>{t("headline")}</h2>
          <strong>{t("slogan")}</strong>
          <ul>
            {["hosts", "scripts", "schedule"].map((k) => (
              <li key={k}>
                <Check size={18} aria-hidden="true" />
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
        <main className="auth-main">{children}</main>
        <footer className="auth-footer">{t("copyright")}</footer>
      </div>
    </div>
  );
}

function Entry({
  name,
  label,
  value,
  onChange,
  password = false,
  visible = false,
  toggle,
  autoComplete,
  focus = false,
  invalid = false,
  disabled = false,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  password?: boolean;
  visible?: boolean;
  toggle?: () => void;
  autoComplete: string;
  focus?: boolean;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations("design");
  return (
    <div className={"auth-field" + (invalid ? " invalid" : "")}>
      <Input
        name={name}
        id={`auth-${name}`}
        autoFocus={focus}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={invalid ? "auth-feedback" : undefined}
        autoComplete={autoComplete}
        type={password ? (visible ? "text" : "password") : "email"}
        placeholder=" "
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <label htmlFor={`auth-${name}`}>{label}</label>
      {password && (
        <button
          className="auth-eye"
          type="button"
          aria-label={t(visible ? "hidePwd" : "showPwd")}
          aria-pressed={visible}
          disabled={disabled}
          onClick={toggle}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      )}
    </div>
  );
}

function Otp({
  value,
  onChange,
  disabled,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  invalid: boolean;
}) {
  const group = useRef<HTMLFieldSetElement>(null);
  const focusDigit = (i: number) =>
    group.current?.querySelectorAll("input")[i]?.focus();
  const t = useTranslations("design");
  const place = (text: string, index: number) => {
    const digits = text.replace(/\D/g, "").slice(0, 6 - index);
    if (!digits) return;
    const start = Math.min(index, value.length);
    const next = (
      value.slice(0, start) +
      digits +
      value.slice(start + digits.length)
    ).slice(0, 6);
    onChange(next);
    focusDigit(Math.min(5, start + digits.length));
  };
  return (
    <fieldset className="auth-otp" disabled={disabled} ref={group}>
      <legend>{t("code")}</legend>
      <div>
        {Array.from({ length: 6 }, (_, i) => (
          <Input
            key={i}
            data-filled={i < value.length || undefined}
            aria-label={t("digit", { n: i + 1 })}
            data-marked={
              i < value.length || (i === value.length && !disabled) || undefined
            }
            aria-invalid={invalid || undefined}
            aria-describedby="otp-status"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            value={value[i] ?? ""}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              if (!e.target.value) {
                onChange(value.slice(0, i) + value.slice(i + 1));
                return;
              }
              place(e.target.value.slice(-6), i);
            }}
            onPaste={(e) => {
              e.preventDefault();
              place(e.clipboardData.getData("text"), i);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace") {
                e.preventDefault();
                const at = value[i] ? i : Math.max(0, i - 1);
                onChange(value.slice(0, at) + value.slice(at + 1));
                focusDigit(at);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                focusDigit(
                  Math.min(
                    5,
                    Math.max(0, i + (e.key === "ArrowLeft" ? -1 : 1)),
                  ),
                );
              } else if (/^\d$/.test(e.key)) {
                e.preventDefault();
                place(e.key, i);
              }
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

// 只有模拟账号在当前标签页的运行内存中存在；任何密码都不写入浏览器存储。
const registrations = new Map<
  string,
  { password: string; workspace: string }
>();
const linkedGoogle = new Set<string>();

// 语言路由会重新挂载表单。只给下一种语言传一次草稿，不写入地址或浏览器存储。
type LocaleDraft = {
  target: string;
  scene: string;
  until: number;
  step: AuthStep;
  flow: AuthFlow;
  email: string;
  pwd: string;
  visible: boolean;
  agree: boolean;
  issue: string;
  challenge: Challenge;
  digits: string;
  usedFault: boolean;
  serial: number;
};
let nextLocaleDraft: LocaleDraft | null = null;

function AuthJourney({
  board,
  preFill,
  failed,
  branch,
}: {
  board: string;
  preFill: boolean;
  failed: boolean;
  branch: string;
}) {
  const t = useTranslations("design"),
    locale = useLocale(),
    router = useRouter();
  const scene = `${board}:${branch}:${preFill}:${failed}`;
  const [draft] = useState(() =>
    nextLocaleDraft?.target === locale &&
    nextLocaleDraft.scene === scene &&
    nextLocaleDraft.until > Date.now()
      ? nextLocaleDraft
      : null,
  );
  useEffect(() => {
    nextLocaleDraft = null;
  }, []);
  const initial = startingStep(board);
  const [step, setStep] = useState<AuthStep>(draft?.step ?? initial);
  const [flow, setFlow] = useState<AuthFlow>(
    draft?.flow ??
      (board.startsWith("SIGNUP")
        ? "signup"
        : board.startsWith("GOOGLE-VERIFY")
          ? "bind"
          : "login"),
  );
  const [email, setEmail] = useState(
    draft?.email ??
      (board.startsWith("SIGNUP") || /CONSENT|OPEN-|READ-/.test(board)
        ? "miao@example.com"
        : board === "MAIL-FORMAT"
          ? "mei.example.com"
          : board === "MAIL-CHANGE"
            ? "mei.new@example.com"
            : board === "MAIL-TEMP"
              ? "mei@inbox.example"
              : preFill ||
                  failed ||
                  (board && !/HOME|MOBILE|FOCUS|HIDDEN/.test(board))
                ? exampleEmail
                : ""),
  );
  const [pwd, setPwd] = useState(
    draft?.pwd ??
      (board.startsWith("SIGNUP")
        ? "Demo2026"
        : preFill || failed || /PWD-|GOOGLE-VERIFY/.test(board)
          ? examplePassword
          : ""),
  );
  const [visible, setVisible] = useState(
    draft?.visible ?? board === "PWD-VISIBLE",
  );
  const [agree, setAgree] = useState(
    draft?.agree ?? board.endsWith("CONSENT-ON"),
  );
  const [issue, setIssue] = useState(
    draft?.issue ?? boardIssues[board] ?? (failed ? "invalidPwd" : ""),
  );
  const [busy, setBusy] = useState(
    !draft && board === "PWD-SUBMIT"
      ? "signing"
      : !draft && board === "MAIL-SENDING"
        ? "sending"
        : !draft && board === "MAIL-VERIFY"
          ? "validating"
          : "",
  );
  const [now, setNow] = useState(() => Date.now());
  const [challenge, setChallenge] = useState(
    () =>
      draft?.challenge ?? {
        ...makeChallenge(
          email,
          now -
            (board === "MAIL-EXPIRED"
              ? 301000
              : board === "MAIL-RESEND" || board === "MAIL-LIMIT"
                ? 62000
                : board === "MAIL-WAIT"
                  ? 12000
                  : 0),
        ),
        attempts: board === "MAIL-LIMIT" ? 0 : board === "MAIL-WRONG" ? 4 : 5,
      },
  );
  const [digits, setDigits] = useState(
    draft?.digits ??
      (/(?:MAIL-CODE|SIGNUP-CODE|VERIFY-CODE|MAIL-RESEND|MAIL-VERIFY)/.test(
        board,
      )
        ? "123456"
        : ""),
  );
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]),
    heading = useRef<HTMLHeadingElement>(null),
    form = useRef<HTMLFormElement>(null),
    refocusCode = useRef(false),
    lastStep = useRef(step),
    usedFault = useRef(draft?.usedFault ?? false),
    serial = useRef(draft?.serial ?? (initial === "otp" ? 1 : 0));
  const wait = (fn: () => void, ms = 620) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (step === "otp" && (lastStep.current !== step || refocusCode.current)) {
      const first = form.current?.querySelector<HTMLInputElement>(".auth-otp input:enabled");
      (first ?? heading.current)?.focus({ preventScroll: true });
      refocusCode.current = false;
    } else if (lastStep.current !== step) {
      if (!(isLoginMethod(lastStep.current) && isLoginMethod(step))) {
        heading.current?.focus({ preventScroll: true });
      }
    }
    lastStep.current = step;
  }, [step, busy]);
  useEffect(() => {
    if (step !== "otp") return;
    const id = setInterval(() => setNow(Date.now()), 350);
    return () => clearInterval(id);
  }, [step]);
  const remaining = clock(challenge, now);
  const held = busy !== "";
  const languageProps = {
    languageBusy:
      held ||
      ["googleWait", "googleCheck", "opening"].includes(step) ||
      issue === "reading",
    beforeLanguageChange(target: string) {
      nextLocaleDraft = {
        target,
        scene,
        until: Date.now() + 15000,
        step,
        flow,
        email,
        pwd,
        visible,
        agree,
        issue,
        challenge,
        digits,
        usedFault: usedFault.current,
        serial: serial.current,
      };
    },
  };
  const address = normalizeEmail(email) || exampleEmail;
  const access=useAccess();
  const knownAccount=access.people.some(p=>p.email===address&&p.status!=="invited"&&p.status!=="revoked")||access.customers.some(c=>c.members.some(m=>m.email===address));
  const fault = (id: string) => {
    if (branch !== id || usedFault.current) return false;
    usedFault.current = true;
    return true;
  };
  const go = (target: AuthStep) => {
    stop();
    setIssue("");
    setBusy("");
    setStep(target);
  };
  const home = () => {
    go("password");
    setPwd("");
    setDigits("");
    setAgree(false);
    setVisible(false);
    setFlow("login");
  };
  function enter(newUser = false, chosen = false, account = address) {
    if(access.blocked.includes(account)){setIssue("stopped");return}
    if (!newUser && !chosen && branch === "no-space") {
      go("noSpace");
      return;
    }
    if (!newUser && !chosen && branch === "pick-space") {
      go("pickSpace");
      return;
    }
    const registered = registrations.get(account);
    const space =
      newUser || registered
        ? (registered?.workspace ?? "My Workspace")
        : chosen
          ? t("liveTeam")
          : "";
    startDemoSession(account, space || null);
    try {
      const key = `demo.web.workspace.${account}`;
      if (space && (newUser || chosen || !localStorage.getItem(key)))
        localStorage.setItem(key, space);
    } catch {
      /* 禁用存储时仍可进入。 */
    }
    router.push(
      `/${locale}/web/?scenario=WEB-WORKBENCH-01${newUser ? "&welcome=1" : ""}`,
    );
  }
  function consent() {
    go("consent");
    setAgree(false);
    if (fault("legal-fail")) setIssue("readFail");
    else if (branch === "legal-updated") setIssue("updated");
  }
  function checkGoogle() {
    if (fault("google-invalid")) {
      go("googleInvalid");
      return;
    }
    if (fault("google-down")) {
      go("googleDown");
      return;
    }
    go("googleCheck");
    wait(finishGoogle);
  }
  function finishGoogle() {
    const account = branch === "google-new" ? "mika@example.com" : exampleEmail;
    setEmail(account);
    if (branch === "google-linked" || linkedGoogle.has(account)) {
      enter(false, false, account);
      return;
    }
    if (branch === "google-new" && !registrations.has(account)) {
      setFlow("login");
      consent();
      return;
    }
    setFlow("bind");
    setPwd("");
    go("bind");
  }
  function google() {
    go("googleWait");
    wait(checkGoogle, 1400);
  }
  function send() {
    if (held || (step === "otp" && clock(challenge, Date.now()).cooldown > 0))
      return;
    if (!validEmail(address)) {
      setIssue("invalidEmail");
      return;
    }
    setIssue("");
    setBusy("sending");
    wait(() => {
      setBusy("");
      if (fault("send-fail")) {
        setIssue("sendFail");
        return;
      }
      const time = Date.now();
      setChallenge(makeChallenge(address, time, serial.current++));
      setNow(time);
      setDigits("");
      go("otp");
    });
  }
  function finishOpen() {
    if (fault("closed")) return go("closed");
    if (fault("open-fail")) return go("openFail");
    if (!registrations.has(address) && address !== exampleEmail)
      registrations.set(address, {
        password: flow === "signup" ? pwd : "",
        workspace: "My Workspace",
      });
    if (branch === "google-new") linkedGoogle.add(address);
    enter(true);
  }
  const resumeBoard = useEffectEvent(() => {
    if (board === "MAIL-SENDING") {
      setBusy("");
      const time = Date.now();
      setChallenge(makeChallenge(address, time, serial.current++));
      setNow(time);
      go("otp");
    } else if (board === "PWD-SUBMIT" || board === "MAIL-VERIFY") enter();
    else if (board === "OPEN-PENDING") finishOpen();
    else if (board === "GOOGLE-WAITING") checkGoogle();
    else if (board === "GOOGLE-CHECKING") finishGoogle();
    else if (board === "CONSENT-LOADING") setIssue("");
  });
  useEffect(() => {
    if (
      draft ||
      ![
        "MAIL-SENDING",
        "PWD-SUBMIT",
        "MAIL-VERIFY",
        "OPEN-PENDING",
        "GOOGLE-WAITING",
        "GOOGLE-CHECKING",
        "CONSENT-LOADING",
      ].includes(board)
    )
      return;
    const timer = setTimeout(resumeBoard, 3600);
    timers.current.push(timer);
    return () => clearTimeout(timer);
  }, [board, draft]);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (held) return;
    if (step === "password" || step === "mail" || step === "signup") {
      if (!validEmail(email)) {
        setIssue("invalidEmail");
        return;
      }
      if (step === "signup") {
        const err = signupPasswordError(pwd);
        if (err) {
          setIssue(err);
          return;
        }
        if (knownAccount || address === exampleEmail || registrations.has(address)) {
          setIssue("exists");
          return;
        }
        setFlow("signup");
        send();
        return;
      }
      if (step === "mail") {
        setFlow("login");
        send();
        return;
      }
      setBusy("signing");
      wait(() => {
        setBusy("");
        if (branch === "stopped") {
          setIssue("stopped");
          return;
        }
        if (
          !pwd ||
          pwd !==
            (registrations.get(address)?.password ??
              (address === exampleEmail ? examplePassword : knownAccount ? "Demo123":null))
        ) {
          setIssue("invalidPwd");
          return;
        }
        enter();
      });
    } else if (step === "otp") {
      if (challenge.attempts === 0 || !remaining.ttl) {
        send();
        return;
      }
      if (digits.length < 6) {
        e.currentTarget
          .querySelectorAll<HTMLInputElement>(".auth-otp input")
          [digits.length]?.focus();
        return;
      }
      setBusy("validating");
      wait(() => {
        setBusy("");
        const r = verifyCode(challenge, address, digits, Date.now());
        if (r !== "ok") {
          refocusCode.current = r === "wrong";
          setIssue(r);
          setDigits("");
          if (r !== "expired")
            setChallenge((c) => ({
              ...c,
              attempts: Math.max(0, c.attempts - 1),
            }));
          return;
        }
        if (flow === "bind") {
          linkedGoogle.add(address);
          enter();
        } else if (
          flow === "signup" ||
          (address !== exampleEmail && !knownAccount && !registrations.has(address))
        )
          consent();
        else enter();
      });
    } else if (step === "bind") {
      if (
        !pwd ||
        pwd !==
          (registrations.get(address)?.password ??
            (address === exampleEmail ? examplePassword : knownAccount ? "Demo123":null))
      ) {
        setIssue("bindWrong");
        return;
      }
      linkedGoogle.add(address);
      enter();
    } else if (step === "bindMail") {
      send();
    } else if (
      (step === "consent" &&
        agree &&
        !["readFail", "reading"].includes(issue)) ||
      step === "openFail"
    ) {
      go("opening");
      wait(finishOpen, 800);
    } else if (step === "pickSpace") enter(false, true);
  }
  const title = (name: string, sub?: string, eyebrow?: string) => (
    <>
      {eyebrow && <p className="auth-eyebrow">{t(eyebrow)}</p>}
      <h1 tabIndex={-1} ref={heading}>
        {t(name)}
      </h1>
      {sub && (
        <p className="auth-sub">{t(sub, { email: maskEmail(address) })}</p>
      )}
    </>
  );
  const feedback =
    issue && !["readFail", "updated", "reading"].includes(issue) ? (
      <p id="auth-feedback" className="auth-feedback" role="alert">
        {t(issue, { n: challenge.attempts })}
      </p>
    ) : null;
  const primary = (key: string, disabled = false) => (
    <Button className="auth-primary" type="submit" data-pending={held || undefined} disabled={held || disabled}>
      {t(busy || key)}
      {held ? (
        <LoaderCircle className="spin" size={17} aria-hidden="true" />
      ) : (
        <ArrowRight size={17} aria-hidden="true" />
      )}
    </Button>
  );
  const emailField = (
    <Entry
      name="email"
      label={t("email")}
      value={email}
      onChange={(v) => {
        setEmail(v);
        setIssue("");
      }}
      autoComplete="email"
      invalid={issue === "invalidEmail"}
    />
  );
  const passwordField = (
    <Entry
      name="password"
      label={t("password")}
      value={pwd}
      onChange={(v) => {
        setPwd(v);
        setIssue("");
      }}
      autoComplete={step === "signup" ? "new-password" : "current-password"}
      password
      disabled={step === "mail"}
      visible={visible}
      toggle={() => setVisible((v) => !v)}
      invalid={!!issue && /Pwd|stopped/.test(issue)}
    />
  );
  const base = isLoginMethod(step);
  const register = step === "signup";
  const verify = step === "otp";
  const codeIssue = !remaining.ttl
    ? "expired"
    : !challenge.attempts
      ? "limit"
      : issue;
  const reading = step === "terms" || step === "privacy";
  if (step === "newSpace" && locale === "ja-JP")
    return (
      <BrandLayout {...languageProps}>
        <section className="auth-form auth-step" data-step="ja-workspace">
          {title("mySpace", "welcomeSpace", "spaceOverview")}
        </section>
      </BrandLayout>
    );
  if (step === "newSpace" || step === "returnSpace")
    return (
      <div className="arrival">
        <header>
          <DesignBrand />
        </header>
        <div className="arrival-crumb">
          {t("space")}　/　{step === "newSpace" ? t("mySpace") : t("liveTeam")}
        </div>
        <nav>
          {t("space")}
          <button
            className="arrival-nav-link"
            type="button"
            onClick={() => enter(step === "newSpace", true)}
          >
            {t("spaceOverview")}
          </button>
        </nav>
        <main>
          <small>{t("spaceOverview")}</small>
          <h1>{step === "newSpace" ? t("mySpace") : t("liveTeam")}</h1>
          <p>{t(step === "newSpace" ? "welcomeSpace" : "restoredSpace")}</p>
          <hr />
          <h2>{t("recent")}</h2>
          <p>
            {step === "newSpace"
              ? t("noRecent")
              : t("currentSpace", { space: t("liveTeam") })}
          </p>
          <button
            className="auth-link mobile-only"
            type="button"
            onClick={() => enter(step === "newSpace", true)}
          >
            {t("overview")}
          </button>
        </main>
      </div>
    );
  return (
    <BrandLayout {...languageProps} intro={!draft && isLoginMethod(initial)}>
      <form
        ref={form}
        key={base ? "login-method" : step}
        data-step={step}
        data-flow={flow}
        className={"auth-form " + (base ? "auth-home" : "auth-step")}
        noValidate
        onSubmit={submit}
        aria-busy={held}
      >
        {base ? (
          <>
            {title("welcome", "intro")}
            {board !== "GOOGLE-HIDDEN" && branch !== "google-hidden" && (
              <>
                <Button
                  className="auth-google"
                  type="button"
                  variant="outline"
                  onClick={google}
                >
                  <Image
                    src={designAsset("google.svg")}
                    alt=""
                    width={20}
                    height={20}
                  />
                  {t("google")}
                </Button>
                <div className="auth-divider">{t("divider")}</div>
              </>
            )}
            <div className="auth-tabs" role="group" aria-label={t("login")}>
              {loginMethods.map((s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={step === s}
                  tabIndex={step === s ? 0 : -1}
                  autoFocus={s === "mail" && board.startsWith("FOCUS")}
                  className={
                    s === "mail" && board.startsWith("FOCUS")
                      ? "compare-focus"
                      : undefined
                  }
                  onClick={() => {
                    go(s);
                    setFlow("login");
                  }}
                  onKeyDown={(event) => {
                    if (event.altKey || event.ctrlKey || event.metaKey) return;
                    let next: 0 | 1;
                    if (event.key === "Home") next = 0;
                    else if (event.key === "End") next = 1;
                    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                      next = s === "password" ? 1 : 0;
                    } else return;
                    event.preventDefault();
                    event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
                    if (step !== loginMethods[next]) {
                      go(loginMethods[next]);
                      setFlow("login");
                    }
                  }}
                >
                  {t(s === "password" ? "passwordMode" : "codeMode")}
                </button>
              ))}
            </div>
            <div className="auth-fields">
              {emailField}
              <div className="auth-password-slot" inert={step === "mail"} aria-hidden={step === "mail" || undefined}>
                <div>{passwordField}</div>
              </div>
            </div>
            {feedback}
            {primary(
              step === "password"
                ? "login"
                : issue === "sendFail"
                  ? "resend"
                  : "send",
            )}
            {step === "password" && (
              <AuthLink
                label={t("registerLink")}
                onClick={() => {
                  go("signup");
                  setPwd("");
                  setFlow("signup");
                }}
              />
            )}
          </>
        ) : register ? (
          <>
            {title("signup", "signupNote", "setupStep")}
            <div className="auth-fields labeled">
              <div>
                <span>{t("email")}</span>
                {emailField}
              </div>
              <div>
                <span>{t("setPassword")}</span>
                {passwordField}
              </div>
            </div>
            {feedback}
            {primary("sendEmail")}
            {<AuthLink label={t("backLogin")} onClick={home} />}
          </>
        ) : verify ? (
          <>
            {title(
              flow === "signup" ? "verifyEmail" : "enterCode",
              flow === "bind" ? "bindCodeSent" : "sentTo",
              flow === "signup"
                ? "verifyStep"
                : flow === "bind"
                  ? "bindStep"
                  : "codeMode",
            )}
            <Otp
              value={digits}
              onChange={(v) => {
                setDigits(v);
                setIssue("");
              }}
              disabled={held || !remaining.ttl || !challenge.attempts}
              invalid={codeIssue === "wrong"}
            />
            <div className="otp-feedback">
              {codeIssue && !held ? (
                <p id="otp-status" className="auth-feedback" role="alert">
                  {t(codeIssue, { n: challenge.attempts })}
                  {!challenge.attempts &&
                    !!remaining.cooldown &&
                    ` ${t("resendIn", { n: remaining.cooldown })}`}
                </p>
              ) : (
                <p id="otp-status" className="auth-timing">
                  {busy === "validating"
                    ? t("validatingNote")
                    : remaining.cooldown
                      ? !digits && flow !== "bind"
                        ? t("waitingForCode", {
                            min: Math.floor(remaining.ttl / 60),
                            sec: remaining.ttl % 60,
                            n: remaining.cooldown,
                          })
                        : t(flow === "bind" ? "resendIn" : "sendAgainIn", {
                            n: remaining.cooldown,
                          })
                      : t("countdown", {
                          min: Math.floor(remaining.ttl / 60),
                          sec: remaining.ttl % 60,
                        })}
                </p>
              )}
              {!remaining.cooldown &&
                remaining.ttl > 0 &&
                challenge.attempts > 0 && (
                  <AuthLink
                    label={t("resend")}
                    disabled={held}
                    onClick={send}
                  />
                )}
            </div>
            {primary(
              !remaining.ttl || !challenge.attempts
                ? "resend"
                : issue === "wrong" || challenge.attempts < 5
                  ? "verifyAgain"
                  : flow === "bind"
                    ? "bindAction"
                    : "verifyEmail",
              (!challenge.attempts && !!remaining.cooldown) ||
                (!!remaining.ttl &&
                  !!challenge.attempts &&
                  digits.length < 6 &&
                  issue !== "wrong"),
            )}
              <div className="auth-actions" inert={held} aria-hidden={held || undefined}>
                {
                  <AuthLink
                    label={t(flow === "bind" ? "usePassword" : "editEmail")}
                    onClick={() => {
                      go(
                        flow === "bind"
                          ? "bind"
                          : flow === "signup"
                            ? "signup"
                            : "mail",
                      );
                      setDigits("");
                      if (flow !== "bind") setIssue("changed");
                    }}
                  />
                }
                {
                  <AuthLink
                    label={t(flow === "bind" ? "cancelLogin" : "backLogin")}
                    onClick={home}
                  />
                }
              </div>
          </>
        ) : step === "bind" || step === "bindMail" ? (
          <>
            {title(
              step === "bind" ? "bind" : "byEmail",
              step === "bind" ? "bindNote" : "bindMailNote",
              "bindStep",
            )}
            <p className="auth-address">
              {t("originalEmail", { email: maskEmail(address) })}
            </p>
            {step === "bind" && (
              <div className="auth-fields labeled">
                <span>{t("originalPwd")}</span>
                {passwordField}
              </div>
            )}
            {feedback}
            {primary(step === "bind" ? "bindAction" : "sendEmail")}
            <div className="auth-actions">
              {
                <AuthLink
                  label={t(step === "bind" ? "useCode" : "usePassword")}
                  onClick={() => go(step === "bind" ? "bindMail" : "bind")}
                />
              }
              {<AuthLink label={t("cancelLogin")} onClick={home} />}
            </div>
          </>
        ) : step === "consent" ? (
          <>
            {title(
              ["reading", "readFail", "updated"].includes(issue)
                ? issue
                : "consent",
              issue === "updated"
                ? "reviewAgain"
                : issue === "reading"
                  ? "readingNote"
                  : issue === "readFail"
                    ? "readFailNote"
                    : "consentNote",
              "consentStep",
            )}
            {locale === "ja-JP" && (
              <p className="auth-verified">
                {t("verifiedAddress", { email: maskEmail(address) })}
              </p>
            )}
            <div className="auth-agreements">
              {
                <AuthLink
                  label={t("terms")}
                  disabled={issue === "reading" || issue === "readFail"}
                  onClick={() => go("terms")}
                />
              }
              {
                <AuthLink
                  label={t("privacy")}
                  disabled={issue === "reading" || issue === "readFail"}
                  onClick={() => go("privacy")}
                />
              }
            </div>
            <label className="auth-consent">
              <input
                type="checkbox"
                disabled={issue === "reading" || issue === "readFail"}
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
              />
              {t("agree")}
            </label>
            {issue === "readFail" && (
              <AuthLink
                label={t("reload")}
                onClick={() => {
                  setIssue("reading");
                  wait(() => setIssue(""));
                }}
              />
            )}
            {primary(
              "openAccount",
              !agree || issue === "reading" || issue === "readFail",
            )}
            {<AuthLink label={t("notNow")} onClick={home} />}
          </>
        ) : reading ? (
          <>
            {title(
              step,
              locale === "ja-JP" && step === "privacy"
                ? "privacyPreview"
                : "legalDemo",
              "legalPreview",
            )}
            {<AuthLink label={t("back")} onClick={() => go("consent")} />}
          </>
        ) : step.startsWith("google") ? (
          <>
            {title(
              step,
              step === "googleWait"
                ? "googleWaitNote"
                : step === "googleCheck"
                  ? "googleCheckNote"
                  : "googleAlternative",
              "googleStep",
            )}
            {step === "googleWait" || step === "googleCheck" ? (
              <div className="auth-progress" />
            ) : (
              <Button className="auth-primary" type="button" onClick={google}>
                {t("googleRetry")}
                <ArrowRight size={17} />
              </Button>
            )}
            {step !== "googleCheck" && (
              <AuthLink
                label={t(step === "googleWait" ? "cancelLogin" : "backLogin")}
                onClick={() => {
                  if (step === "googleWait") go("googleCancel");
                  else home();
                }}
              />
            )}
          </>
        ) : (
          <>
            {title(
              step,
              step === "opening"
                ? "openingNote"
                : step === "closed"
                  ? "closedNote"
                  : step === "pickSpace"
                    ? "pickNote"
                    : step === "noSpace"
                      ? "noSpaceNote"
                      : "retryNote",
              step === "pickSpace" || step === "noSpace" ? "space" : "progress",
            )}
            {step === "opening" ? (
              <div className="auth-progress" />
            ) : step === "openFail" ? (
              primary("retryOpen")
            ) : step === "pickSpace" ? (
              primary("enterSpace")
            ) : null}
            {step !== "opening" && (
              <AuthLink label={t("backLogin")} onClick={home} />
            )}
          </>
        )}
      </form>
      <span className="sr-only" role="status">{busy ? t(busy) : ""}</span>
    </BrandLayout>
  );
}

export function LoginPage() {
  const q = useSearchParams();
  const { scenario, resetKey, viewState } = useScenario();
  const board = (q.get("board") ?? "").replace(/^FIG-/, "");
  const branch = q.get("case") ?? "";
  return (
    <AuthJourney
      key={`${board}:${scenario.id}:${resetKey}:${viewState}:${branch}`}
      board={board}
      branch={branch}
      preFill={q.has("scenario") && viewState === "normal" && !board}
      failed={viewState === "error" && !board}
    />
  );
}
