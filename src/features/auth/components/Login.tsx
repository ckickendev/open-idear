"use client";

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

  const onSubmit = async (data: LoginFormInputs, event: any) => {
    event.preventDefault();
    setIsLoading(true);
    console.log(data);
    event.preventDefault();
    try {
      const res = await authApi.login(data);
      if (res.success) {
        setToken(res.data.data.access_token);
        setCurrentUser(res.data.data.user);
        setCurrentUserId(res.data.data.user._id);
        setIsLoading(false);
        setIsAuthenFromDisplay(false);
        setAuthenState(0);
      } else {
        setIsLoading(false);
        setErrorSv(res.message || "An error occurred");
      }
      return;
    } catch (err: any) {
      setIsLoading(false);
      setErrorSv(err?.response?.data?.error || err?.message);
    }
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
        <span className="sr-only">{t("component.authen.login.close")}</span>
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
          {t("component.authen.login.title")}
        </h2>
        <p className="mt-2 text-center text-sm text-muted-foreground max-w">
          <span
            onClick={() => setAuthenState(2)}
            className="font-medium text-blue-600 hover:text-blue-500 cursor-pointer"
          >
            &nbsp;{t("component.authen.login.create")}
          </span>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-background py-8 px-4 shadow sm:rounded-lg sm:px-10">
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6"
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
                  type="email"
                  autoComplete="email"
                  required
                  className="appearance-none rounded-md relative block w-full px-3 py-2 border border-border placeholder-gray-500 text-foreground focus:outline-none focus:ring-ring focus:border-primary focus:z-10 sm:text-sm"
                  placeholder={t(
                    "component.authen.login.useroremail_placeholder",
                  )}
                  {...register("account")}
                />
                {errors.account && (
                  <p className="text-red-500 text-xs">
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
                  className="appearance-none rounded-md relative block w-full px-3 py-2 border border-border placeholder-gray-500 text-foreground focus:outline-none focus:ring-ring focus:border-primary focus:z-10 sm:text-sm"
                  placeholder={t("component.authen.login.password_placeholder")}
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-red-500 text-xs">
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
                  className="h-4 w-4 text-indigo-600 focus:ring-ring border-border rounded"
                />
                <label
                  htmlFor="remember_me"
                  className="ml-2 block text-sm text-foreground"
                >
                  {t("component.authen.login.remember")}
                </label>
              </div>

              <div className="text-sm">
                <a
                  href="#"
                  className="font-medium text-blue-600 hover:text-blue-500"
                  onClick={() => setAuthenState(4)}
                >
                  {t("component.authen.login.forgot")}
                </a>
              </div>
            </div>
            {errorSv && <p className="text-red-500 text-xs">{errorSv}</p>}
            <div>
              <button
                type="submit"
                className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring"
              >
                {t("component.authen.login.signIn")}
              </button>
            </div>
          </form>
          <div className="mt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-muted text-muted-foreground">
                  {t("component.authen.login.continue")}
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="h-full">
                <a
                  href="#"
                  aria-label="Continue with Facebook"
                  className="h-full w-full flex items-center justify-center px-8 py-3 border border-border rounded-md shadow-sm text-sm font-medium text-foreground/80 bg-background hover:bg-muted/30 transition-colors"
                >
                  <svg
                    className="h-5 w-5 text-[#1877F2]"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12Z" />
                  </svg>
                </a>
              </div>
              <div className="h-full">
                <a
                  href="#"
                  aria-label="Continue with Twitter"
                  className="h-full w-full flex items-center justify-center px-8 py-3 border border-border rounded-md shadow-sm text-sm font-medium text-foreground/80 bg-background hover:bg-muted/30 transition-colors"
                >
                  <svg
                    className="h-5 w-5 text-[#1DA1F2]"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M22.46 6c-.77.35-1.6.58-2.46.69a4.3 4.3 0 0 0 1.88-2.38 8.59 8.59 0 0 1-2.72 1.04 4.28 4.28 0 0 0-7.32 3.91A12.16 12.16 0 0 1 3.04 4.78a4.28 4.28 0 0 0 1.32 5.72 4.24 4.24 0 0 1-1.94-.54v.05a4.28 4.28 0 0 0 3.43 4.2 4.3 4.3 0 0 1-1.93.07 4.29 4.29 0 0 0 4 2.98A8.59 8.59 0 0 1 2 19.04a12.13 12.13 0 0 0 6.56 1.92c7.88 0 12.2-6.53 12.2-12.2 0-.19 0-.37-.01-.56A8.72 8.72 0 0 0 22.46 6Z" />
                  </svg>
                </a>
              </div>
              <div className="h-full">
                <a
                  href="#"
                  aria-label="Continue with Google"
                  className="h-full w-full flex items-center justify-center px-8 py-3 border border-border rounded-md shadow-sm text-sm font-medium text-foreground/80 bg-background hover:bg-muted/30 transition-colors"
                >
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
                    />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Login;
