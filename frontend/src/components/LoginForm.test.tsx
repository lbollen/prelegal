// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./LoginForm";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
});

describe("LoginForm", () => {
  it.each([
    ["nothing", "", ""],
    ["any details", "not an email", "secret"],
  ])("enters the platform with %s, without sending or storing it", (_, email, password) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(push).toHaveBeenCalledExactlyOnceWith("/draft/");
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });

  it("keeps the details out of the URL if submitted before scripts load", () => {
    render(<LoginForm />);
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("password");
    for (const label of ["Email", "Password"]) {
      expect(screen.getByLabelText(label).hasAttribute("name")).toBe(false);
    }
  });
});
