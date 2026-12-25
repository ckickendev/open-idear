"use client";

import { getErrorMessage } from "@/lib/feedback";
import { toast } from "sonner";
import { pressable } from "@/lib/a11y";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signUpSchema } from "./authentication";
import { authApi } from "@/features/auth/api/auth.api";
import { useState } from "react";
import Image from "next/image";
import { useTranslation } from "@/app/hook/useTranslation";

type SignUpInputs = {
  email: string;
  username: string;
  password: string;
  repassword: string;
};

type ModalAuthen = {
  setAuthenState: any;
  setIsLoading: any;
  setIsAuthenFromDisplay: any;
};

export const SignUp = ({
  setAuthenState,
  setIsLoading,
  setIsAuthenFromDisplay,
}: ModalAuthen) => {
  const { t } = useTranslation();
  const [errorSv, setErrorSv] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignUpInputs>({
    resolver: zodResolver(signUpSchema),
  });

  const fail = (source: unknown) => {
    const reason = getErrorMessage(source, t("feedback.tryAgain"));
    setErrorSv(reason);
    toast.error(t("feedback.signUpFailed"), { description: reason });
  };

  const onSubmit = async (data: SignUpInputs, event: any) => {
    setErrorSv("");
    setIsLoading(true);
    event.preventDefault();
    try {
      const res = await authApi.register(data);
      if (res.success) {
        localStorage.setItem("user_signup", res.data.user);
        setIsLoading(false);
        setAuthenState(3);
        toast.success(t("feedback.signUpOk"), {
          description: t("feedback.signUpOkDesc"),
          duration: 8000,
        });
      } else {
        fail(res);
        setIsLoading(false);
      }
      return;
    } catch (err: any) {
      fail(err);
      setIsLoading(false);
    }
  };

  const onInvalid = () => toast.error(t("feedback.checkForm"));

  return (
    <>
      <button
        type="button"
        className="absolute top-3 right-3 inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        data-modal-hide="static-modal"
        onClick={() => setIsAuthenFromDisplay(0)}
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
        <span className="sr-only">{t("a11y.close")}</span>
      </button>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center">
          <div className="flex items-center justify-center">
            <Image
              src="/logo.png"
              alt="open-idear logo image"
              width={106}
              height={70}
            />
          </div>
          {/* <h1 className="text-2xl font-semibold text-primary flex items-center justify-center">
 <span className="text-3xl font-bold">Open</span>
 Trash
 </h1> */}
          <p className="text-muted-foreground text-sm mt-1">
            {t("component.authen.signUp.des")}
          </p>
        </div>

        <h2 className="mt-3 text-center text-2xl font-bold tracking-tight text-foreground">
          {t("component.authen.signUp.title")}
        </h2>
      </div>

      <div className="mt-6 w-full sm:mx-auto sm:w-full sm:max-w-md">
        <div>
          <form
            onSubmit={handleSubmit(onSubmit, onInvalid)}
            className="space-y-4"
            action="#"
            method="POST"
          >
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-foreground/80"
              >
                {t("component.authen.signUp.email")}
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="block w-full h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30 sm:text-sm"
                  placeholder={t("component.authen.signUp.email_placeholder")}
                  {...register("email")}
                />
                {errors.email && (
                  <p role="alert" className="mt-1.5 text-xs text-destructive">{errors.email.message}</p>
                )}
              </div>
            </div>
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-medium text-foreground/80"
              >
                {t("component.authen.signUp.username_placeholder")}
              </label>
              <div className="mt-1">
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  required
                  className="block w-full h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30 sm:text-sm"
                  placeholder={t("component.authen.signUp.username_placeholder")}
                  {...register("username")}
                />
                {errors.username && (
                  <p role="alert" className="mt-1.5 text-xs text-destructive">
                    {errors.username.message}
                  </p>
                )}
              </div>
            </div>
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-foreground/80"
              >
                {t("component.authen.signUp.password")}
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="block w-full h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30 sm:text-sm"
                  placeholder={t(
                    "component.authen.signUp.password_placeholder",
                  )}
                  {...register("password")}
                />
                {errors.password && (
                  <p role="alert" className="mt-1.5 text-xs text-destructive">
                    {errors.password.message}
                  </p>
                )}
              </div>
            </div>
            <div>
              <label
                htmlFor="re-password"
                className="block text-sm font-medium text-foreground/80"
              >
                {t("component.authen.signUp.confirm_password")}
              </label>
              <div className="mt-1">
                <input
                  id="re-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="block w-full h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30 sm:text-sm"
                  placeholder={t(
                    "component.authen.signUp.confirm_password_placeholder",
                  )}
                  {...register("repassword")}
                />
              </div>
            </div>
            {errorSv && <p role="alert" className="mt-1.5 text-xs text-destructive">{errorSv}</p>}
            <div>
              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {t("component.authen.signUp.su")}
              </button>
            </div>
          </form>
          <div className="mt-6">
            <div className="mt-4 text-center">
              <p className="text-muted-foreground text-sm">
                {t("component.authen.signUp.have_account")}
                <span
                  {...pressable(() => setAuthenState(1))}
                  className="ml-1 text-primary font-medium hover:underline cursor-pointer"
                >
                  {t("component.authen.signUp.lg_now")}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
