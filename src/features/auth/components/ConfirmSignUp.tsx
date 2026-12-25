"use client";

import { getErrorMessage } from "@/lib/feedback";
import { toast } from "sonner";
import { pressable } from "@/lib/a11y";
import { authApi } from "@/features/auth/api/auth.api";
import { useRef, useState } from "react";
import Image from "next/image";
import { useTranslation } from "@/app/hook/useTranslation";

type ModalAuthen = {
  setAuthenState: any;
  setIsLoading: any;
  setIsAuthenFromDisplay: any;
};

const ConfirmSignUp = ({
  setAuthenState,
  setIsLoading,
  setIsAuthenFromDisplay,
}: ModalAuthen) => {
  const inputRef1 = useRef<HTMLInputElement>(null);
  const inputRef2 = useRef<HTMLInputElement>(null);
  const inputRef3 = useRef<HTMLInputElement>(null);
  const inputRef4 = useRef<HTMLInputElement>(null);
  const inputRef5 = useRef<HTMLInputElement>(null);
  const inputRef6 = useRef<HTMLInputElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const [errorSv, setErrorSv] = useState("");

  const { t } = useTranslation();

  const fail = (source: unknown) => {
    const reason = getErrorMessage(source, t("feedback.tryAgain"));
    setErrorSv(reason);
    toast.error(t("feedback.confirmFailed"), { description: reason });
  };

  const onSubmit = async (event: any) => {
    event.preventDefault();
    setIsLoading(true);

    if (
      !inputRef1.current ||
      !inputRef2.current ||
      !inputRef3.current ||
      !inputRef4.current ||
      !inputRef5.current ||
      !inputRef6.current
    ) {
      setIsLoading(false);
      return;
    }
    const token =
      inputRef1.current.value +
      inputRef2.current.value +
      inputRef3.current.value +
      inputRef4.current.value +
      inputRef5.current.value +
      inputRef6.current.value;

    if (!new RegExp(`^[0-9]{${6}}$`).test(token)) {
      setErrorSv(t("feedback.codeInvalid"));
      toast.error(t("feedback.codeInvalid"));
      setIsLoading(false);
      return;
    }

    try {
      const loginInfo = {
        token,
        user_authen: localStorage.getItem("user_signup"),
      };

      const res = await authApi.confirmRegister(loginInfo);
      setIsLoading(false);
      if (res.success) {
        localStorage.removeItem("user_signup");
        toast.success(t("feedback.confirmOk"));
        setAuthenState(1);
      } else {
        fail(res);
      }
    } catch (err: any) {
      setIsLoading(false);
      fail(err);
    }
  };

  const handleInput = (e: any, index: number) => {
    setErrorSv("");
    const { target } = e;
    if (target.value) {
      if (index < 6) {
        switch (index) {
          case 1:
            inputRef2.current?.focus();
            break;
          case 2:
            inputRef3.current?.focus();
            break;
          case 3:
            inputRef4.current?.focus();
            break;
          case 4:
            inputRef5.current?.focus();
            break;
          case 5:
            inputRef6.current?.focus();
            break;
        }
      } else {
        submit.current?.focus();
      }
    }
  };

  const handlePaste = (e: any) => {
    e.preventDefault();
    setErrorSv("");
    const text = e.clipboardData.getData("text");
    if (!new RegExp(`^[0-9]{${6}}$`).test(text)) {
      setErrorSv(t("feedback.codeInvalid"));
      toast.error(t("feedback.codeInvalid"));
      return;
    }
    const digits = text.split("");
    inputRef1.current!.value = digits[0];
    inputRef2.current!.value = digits[1];
    inputRef3.current!.value = digits[2];
    inputRef4.current!.value = digits[3];
    inputRef5.current!.value = digits[4];
    inputRef6.current!.value = digits[5];

    submit.current?.focus();
  };

  return (
    <>
      <button
        type="button"
        className="text-muted-foreground bg-transparent hover:bg-muted hover:text-foreground rounded-lg text-sm w-8 h-8 ms-auto inline-flex justify-center items-center cursor-pointer dark:hover:bg-accent dark:hover:text-white"
        data-modal-hide="static-modal"
        onClick={() => setIsAuthenFromDisplay(false)}
      >
        <svg
          className="w-3 h-3"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 14 14"
        >
          <path
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6"
          />
        </svg>
        <span className="sr-only">
          {t("component.authen.confirm_signup.close")}
        </span>
      </button>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex items-center justify-center">
          <Image
            src="/logo.png"
            alt="open-idear logo image"
            width={152}
            height={100}
          />
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-foreground">
          {t("component.authen.confirm_signup.confirm")}
        </h2>
        <p className="mt-2 text-center text-sm text-muted-foreground max-w">
          {t("component.authen.confirm_signup.check_email")}
        </p>
        <p className="mt-2 text-center text-sm text-muted-foreground max-w">
          {t("component.authen.confirm_signup.or")}
          <span
            {...pressable(() => setAuthenState(2))}
            className="font-medium text-primary hover:text-blue-500 cursor-pointer"
          >
            &nbsp; {t("component.authen.confirm_signup.now")}
          </span>
        </p>
      </div>
      {/* text-center px-4 sm:px-8 py-10 rounded-xl */}
      <div className="max-w-md mx-auto text-center py-10 rounded-xl">
        <form id="otp-form">
          <div className="flex items-center justify-center gap-2">
            <input
              type="text"
              className="w-14 h-14 text-center text-2xl font-extrabold text-foreground bg-background border border-transparent hover:border-border appearance-none rounded p-4 outline-none focus:bg-background focus:border-primary focus:ring-2 focus:ring-ring"
              pattern="\d*"
              maxLength={1}
              onInput={(e) => handleInput(e, 1)}
              onPaste={handlePaste}
              ref={inputRef1}
            />
            <input
              type="text"
              className="w-14 h-14 text-center text-2xl font-extrabold text-foreground bg-background border border-transparent hover:border-border appearance-none rounded p-4 outline-none focus:bg-background focus:border-primary focus:ring-2 focus:ring-ring"
              maxLength={1}
              onInput={(e) => handleInput(e, 2)}
              ref={inputRef2}
            />
            <input
              type="text"
              className="w-14 h-14 text-center text-2xl font-extrabold text-foreground bg-background border border-transparent hover:border-border appearance-none rounded p-4 outline-none focus:bg-background focus:border-primary focus:ring-2 focus:ring-ring"
              maxLength={1}
              onInput={(e) => handleInput(e, 3)}
              ref={inputRef3}
            />
            <input
              type="text"
              className="w-14 h-14 text-center text-2xl font-extrabold text-foreground bg-background border border-transparent hover:border-border appearance-none rounded p-4 outline-none focus:bg-background focus:border-primary focus:ring-2 focus:ring-ring"
              maxLength={1}
              onInput={(e) => handleInput(e, 4)}
              ref={inputRef4}
            />
            <input
              type="text"
              className="w-14 h-14 text-center text-2xl font-extrabold text-foreground bg-background border border-transparent hover:border-border appearance-none rounded p-4 outline-none focus:bg-background focus:border-primary focus:ring-2 focus:ring-ring"
              maxLength={1}
              onInput={(e) => handleInput(e, 5)}
              ref={inputRef5}
            />
            <input
              type="text"
              className="w-14 h-14 text-center text-2xl font-extrabold text-foreground bg-background border border-transparent hover:border-border appearance-none rounded p-4 outline-none focus:bg-background focus:border-primary focus:ring-2 focus:ring-ring"
              maxLength={1}
              onInput={(e) => handleInput(e, 6)}
              ref={inputRef6}
            />
          </div>
          {errorSv && <p className="text-red-500 text-xs">{errorSv}</p>}

          <div className="max-w-[260px] mx-auto mt-4">
            <button
              type="submit"
              onClick={onSubmit}
              ref={submit}
              className="w-full inline-flex justify-center whitespace-nowrap rounded-lg bg-blue-500 px-3.5 py-2.5 text-sm font-medium text-white shadow-sm shadow-blue-950/10 hover:bg-blue-600 focus:outline-none focus:bg-red focus:ring focus:ring-ring focus-visible:outline-none focus-visible:ring focus-visible:ring-blue-300 transition-colors duration-150"
            >
              Verify
              {t("component.authen.confirm_signup.account")}
            </button>
          </div>
        </form>
        <div className="text-sm text-muted-foreground mt-4">
          {t("component.authen.confirm_signup.did")}{" "}
          <a
            className="font-medium text-blue-500 hover:text-primary"
            href="#0"
          >
            {t("component.authen.confirm_signup.resend")}
          </a>
        </div>
      </div>
    </>
  );
};

export default ConfirmSignUp;
