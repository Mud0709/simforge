"use client";

import { Component, Fragment, type ReactNode } from "react";

/**
 * A link can hold settings that no form would send, such as a case that doesn't exist, and a page
 * can fail to draw them. Then the settings are taken out of the address and the page starts again
 * on its usual ones. Any other failure goes on to the site's own error page.
 */
export class LinkGuard extends Component<
  { children: ReactNode },
  { error: unknown; failed: boolean; recovered: boolean }
> {
  state = { error: null as unknown, failed: false, recovered: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true };
  }

  componentDidCatch() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("setup")) return;
    url.searchParams.delete("setup");
    window.history.replaceState(window.history.state, "", url);
    this.setState({ failed: false, recovered: true });
  }

  render() {
    const { error, failed, recovered } = this.state;
    if (failed) {
      if (recovered || !new URLSearchParams(window.location.search).has("setup")) throw error;
      return null; // for a moment, until componentDidCatch has cleared the address
    }
    return (
      <>
        {recovered && (
          <p className="api-error" role="alert">
            This link is damaged, so the page opened on its usual settings.
          </p>
        )}
        <Fragment key={recovered ? "again" : "first"}>{this.props.children}</Fragment>
      </>
    );
  }
}
