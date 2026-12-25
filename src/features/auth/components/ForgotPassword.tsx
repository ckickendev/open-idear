"use client";

import { getErrorMessage } from "@/lib/feedback";
import { toast } from "sonner";
import { pressable } from "@/lib/a11y";
import { ENV } from "@/api/const";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  forgotPasswordSchema,
} from "./authentication";
import axios from "axios";
import { useState } from "react";
import Image from "next/image";
import { useTranslation } from "@/app/hook/useTranslation";

type ForgotPasswordInputs = {
  account: string;
};

type ModalAuthen = {
  setAuthenState: any;
  setIsLoading: any;
  setIsAuthenFromDisplay: any;
};

export const ForgotPassword = ({
  setAuthenState,
  setIsLoading,
  setIsAuthenFromDisplay,
}: ModalAuthen) => {
  const { t } = useTranslation();
  const [errorSv, setErrorSv] = useState("");
  const [emailSent, setEmailSent] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInputs>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (data: ForgotPasswordInputs, event: any) => {
    setErrorSv("");
    setIsLoading(true);
    event.preventDefault();
    try {
      const res = await axios.post(
        `${ENV.ROOT_API}/auth/sendEmailResetPassword`,
        data,
      );
      setEmailSent(res.data.email);
      toast.success(t("feedback.resetSent"), {
        description: t("feedback.resetSentDesc", { email: res.data.email }),
      });
      setIsLoading(false);
      return;
    } catch (err: any) {
      const reason = getErrorMessage(err, t("feedback.tryAgain"));
      setErrorSv(reason);
      toast.error(t("feedback.resetSendFailed"), { description: reason });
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
        <span className="sr-only">
          {t("component.authen.forgotPass.close")}
        </span>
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
          <p className="text-muted-foreground text-sm mt-1">
            {t("component.authen.forgotPass.des")}
          </p>
        </div>

        <h2 className="mt-3 text-center text-2xl font-bold tracking-tight text-foreground">
          {t("component.authen.forgotPass.title")}
        </h2>
      </div>

      {!emailSent ? (
        <>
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
                    htmlFor="account"
                    className="block text-sm font-medium text-foreground/80"
                  >
                    {t("component.authen.forgotPass.content")}
                  </label>
                  <div className="mt-1">
                    <input
                      id="account"
                      required
                      className="block w-full h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30 sm:text-sm"
                      placeholder={t(
                        "component.authen.forgotPass.content_placeholder",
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
                {errorSv && <p role="alert" className="mt-1.5 text-xs text-destructive">{errorSv}</p>}
                <div>
                  <button
                    type="submit"
                    className="flex h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    {t("component.authen.forgotPass.sendEmail")}
                  </button>
                </div>
              </form>
              <div className="mt-6">
                <div className="mt-4 text-center">
                  <p className="text-muted-foreground text-sm">
                    {t("component.authen.forgotPass.have")}
                    <span
                      {...pressable(() => setAuthenState(1))}
                      className="ml-1 text-primary font-medium hover:underline cursor-pointer"
                    >
                      {t("component.authen.forgotPass.login_now")}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="mt-6 w-full sm:mx-auto sm:w-full sm:max-w-md">
            <div>
              <div className="flex-shrink-0 flex items-center justify-center">
                <div className="flex items-center justify-center h-14 w-14 rounded-full bg-blue-500 text-white">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="1.5"
                    stroke="currentColor"
                    className="w-6 h-6"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                    />
                  </svg>
                </div>
              </div>
              <p className="text-muted-foreground text-center my-4">
                We sent an email to {emailSent}.
              </p>
              <p className="text-muted-foreground text-center my-4">
                Open it to continue resetting your password.
              </p>
              <div>
                <button
                  onClick={() => setAuthenState(1)}
                  className="flex h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  {t("component.authen.forgotPass.login_now")}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};
