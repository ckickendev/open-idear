"use client";

import { getErrorMessage } from "@/lib/feedback";
import { toast } from "sonner";
import { pressable } from "@/lib/a11y";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { loginSchema } from "./authentication";
import { authApi } from "@/features/auth/api/auth.api";
import { setToken } from "@/lib/api/axios";
import { useState } from "react";
import authenticationStore from "@/store/AuthenticationStore";
import Image from "next/image";
import { useTranslation } from "@/app/hook/useTranslation";

type LoginFormInputs = {
  account: string;
  password: string;
};

type ModalAuthen = {
  setAuthenState: any;
  setIsLoading: any;
  setIsAuthenFromDisplay: any;
};

const Login = ({
  setAuthenState,
  setIsLoading,
  setIsAuthenFromDisplay,
}: ModalAuthen) => {
  const { t } = useTranslation();
  const setCurrentUser = authenticationStore((state) => state.setCurrentUser);
  const setCurrentUserId = authenticationStore(
    (state) => state.setCurrentUserID,
  );
  const [errorSv, setErrorSv] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormInputs>({
    resolver: zodResolver(loginSchema),
  });

  const fail = (source: unknown) => {
    const reason = getErrorMessage(source, t("feedback.tryAgain"));
    setErrorSv(reason);
    toast.error(t("feedback.signInFailed"), { description: reason });
  };

  const onSubmit = async (data: LoginFormInputs, event: any) => {
    event.preventDefault();
    setErrorSv("");
    setIsLoading(true);
    event.preventDefault();
    try {
      const res = await authApi.login(data);
      if (res.success) {
        setToken(res.data.data.access_token);
        // The login answer only has `id`, email and role. Without `_id` the app does not see the user as signed in.
        const { user } = res.data.data;
        const profile = await authApi.getProfile();
        const currentUser = profile.data?.userInfo ?? { ...user, _id: user._id ?? user.id };
        setCurrentUser(currentUser);
        setCurrentUserId(currentUser._id);
        setIsLoading(false);
        setIsAuthenFromDisplay(false);
        setAuthenState(0);
        toast.success(
          t("feedback.signInOk", { name: currentUser.name || currentUser.username || currentUser.email }),
        );
      } else {
        setIsLoading(false);
        fail(res);
      }
      return;
    } catch (err: any) {
      setIsLoading(false);
      fail(err);
    }
  };

  const onInvalid = () => toast.error(t("feedback.checkForm"));

  return (
    <>
      <button
        type="button"
        className="absolute top-3 right-3 inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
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
        <span className="sr-only">{t("component.authen.login.close")}</span>
      </button>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex items-center justify-center">
          <Image
            src="/logo.png"
            alt="open-idear logo image"
            width={106}
            height={70}
          />
        </div>
        <h2 className="mt-3 text-center text-2xl font-bold tracking-tight text-foreground">
          {t("component.authen.login.title")}
        </h2>
        <p className="mt-2 text-center text-sm text-muted-foreground max-w">
          <span
            {...pressable(() => setAuthenState(2))}
            className="font-medium text-primary hover:underline cursor-pointer"
          >
            &nbsp;{t("component.authen.login.create")}
          </span>
        </p>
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
                {t("component.authen.login.useroremail")}
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  type="text"
                  autoComplete="username"
                  required
                  className="block w-full h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30 sm:text-sm"
                  placeholder={t(
                    "component.authen.login.useroremail_placeholder",
                  )}
                  {...register("account")}
                />
                {errors.account && (
                  <p role="alert" className="mt-1.5 text-xs text-destructive">
                    {errors.account.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-foreground/80"
              >
                {t("component.authen.login.password")}
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="block w-full h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30 sm:text-sm"
                  placeholder={t("component.authen.login.password_placeholder")}
                  {...register("password")}
                />
                {errors.password && (
                  <p role="alert" className="mt-1.5 text-xs text-destructive">
                    {errors.password.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <input
                  id="remember_me"
                  name="remember_me"
                  type="checkbox"
                  className="h-4 w-4 text-primary focus:ring-ring border-border rounded"
                />
                <label
                  htmlFor="remember_me"
                  className="ml-2 block text-sm text-foreground"
                >
                  {t("component.authen.login.remember")}
                </label>
              </div>

              <div className="text-sm">
                <button
                  type="button"
                  className="font-medium text-primary hover:underline"
                  onClick={() => setAuthenState(4)}
                >
                  {t("component.authen.login.forgot")}
                </button>
              </div>
            </div>
            {errorSv && <p role="alert" className="mt-1.5 text-xs text-destructive">{errorSv}</p>}
            <div>
              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {t("component.authen.login.signIn")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};

export default Login;
