/**
 * Shell panels that load their code on first open (#87): a placeholder with the panel's
 * props until the code arrives, the content straight away once it's loaded, and another
 * try after a failed load.
 */

import { act, render, screen } from "@testing-library/react";
import { lazyPanel } from "@/components/AppShell/lazyPanels";

interface GreetingProps {
  name: string;
}

function Greeting({ name }: GreetingProps) {
  return <p>Hello {name}</p>;
}

function GreetingPlaceholder({ name }: GreetingProps) {
  return <p>Loading {name}</p>;
}

/** A loader the test resolves or rejects by hand. */
function controlledLoader() {
  const calls: Array<{
    resolve: (component: typeof Greeting) => void;
    reject: (error: Error) => void;
  }> = [];
  const load = jest.fn(
    () =>
      new Promise<typeof Greeting>((resolve, reject) => {
        calls.push({ resolve, reject });
      })
  );
  return { load, calls };
}

describe("lazyPanel", () => {
  it("shows the placeholder with the panel's props until the code loads", async () => {
    const { load, calls } = controlledLoader();
    const { Panel } = lazyPanel<GreetingProps>(load, GreetingPlaceholder);

    render(<Panel name="Ada" />);
    expect(screen.getByText("Loading Ada")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);

    await act(async () => calls[0].resolve(Greeting));
    expect(screen.getByText("Hello Ada")).toBeInTheDocument();
    expect(screen.queryByText("Loading Ada")).not.toBeInTheDocument();
  });

  it("renders the content on the first render once preloaded, without loading again", async () => {
    const { load, calls } = controlledLoader();
    const { Panel, preload } = lazyPanel<GreetingProps>(load, GreetingPlaceholder);

    const preloaded = preload();
    calls[0].resolve(Greeting);
    await preloaded;

    render(<Panel name="Grace" />);
    expect(screen.getByText("Hello Grace")).toBeInTheDocument();
    expect(screen.queryByText("Loading Grace")).not.toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("shares one load between a preload and an open that happen together", async () => {
    const { load, calls } = controlledLoader();
    const { Panel, preload } = lazyPanel<GreetingProps>(load, GreetingPlaceholder);

    void preload();
    render(<Panel name="Lin" />);
    expect(load).toHaveBeenCalledTimes(1);

    await act(async () => calls[0].resolve(Greeting));
    expect(screen.getByText("Hello Lin")).toBeInTheDocument();
  });

  it("keeps the placeholder after a failed load and tries again on the next open", async () => {
    const { load, calls } = controlledLoader();
    const { Panel } = lazyPanel<GreetingProps>(load, GreetingPlaceholder);

    const first = render(<Panel name="Ada" />);
    await act(async () => calls[0].reject(new Error("offline")));
    expect(screen.getByText("Loading Ada")).toBeInTheDocument();
    first.unmount();

    render(<Panel name="Ada" />);
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => calls[1].resolve(Greeting));
    expect(screen.getByText("Hello Ada")).toBeInTheDocument();
  });
});
