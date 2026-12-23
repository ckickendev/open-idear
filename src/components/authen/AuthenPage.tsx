"use client";

import { useState } from "react";
import { SignUp } from "@/features/auth/components/SignUp";
import Login from "@/features/auth/components/Login";
import LoadingComponent from "@/components/common/Loading";
import ConfirmSignUp from "@/features/auth/components/ConfirmSignUp";
import { ForgotPassword } from "@/features/auth/components/ForgotPassword";
import authenticationStore from "@/store/AuthenticationStore";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export const AuthenPage = () => {
  const setIsAuthenFromDisplay = authenticationStore(
    (state) => state.setIsAuthenFromDisplay,
  );
  const authenState = authenticationStore((state) => state.state);
  const setAuthenState = authenticationStore((state) => state.setState);
  const [isLoading, setIsLoading] = useState(false);

  const renderCore = () => {
    switch (authenState) {
      case 1: {
        return (
          <Login
            setAuthenState={setAuthenState}
            setIsLoading={setIsLoading}
            setIsAuthenFromDisplay={setIsAuthenFromDisplay}
          />
        );
      }
      case 2: {
        return (
          <SignUp
            setAuthenState={setAuthenState}
            setIsLoading={setIsLoading}
            setIsAuthenFromDisplay={setIsAuthenFromDisplay}
          />
        );
      }
      case 3: {
        return (
          <ConfirmSignUp
            setAuthenState={setAuthenState}
            setIsLoading={setIsLoading}
            setIsAuthenFromDisplay={setIsAuthenFromDisplay}
          />
        );
      }
      case 4: {
        return (
          <ForgotPassword
            setAuthenState={setAuthenState}
            setIsLoading={setIsLoading}
            setIsAuthenFromDisplay={setIsAuthenFromDisplay}
          />
        );
      }
      default: {
        return <></>;
      }
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          setIsAuthenFromDisplay(false);
          setAuthenState(0);
        }
      }}
    >
      <DialogContent
        aria-label="Account authentication"
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col items-stretch justify-start gap-0 overflow-y-auto border-border bg-card px-5 py-8 shadow-xl sm:rounded-2xl sm:px-8"
      >
        <DialogTitle className="sr-only">Account authentication</DialogTitle>
        <LoadingComponent isLoading={isLoading} />
        {renderCore()}
      </DialogContent>
    </Dialog>
  );
};
