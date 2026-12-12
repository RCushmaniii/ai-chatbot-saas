import { defineConfig, devices } from "@playwright/test";

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
import { config } from "dotenv";

config({
	path: ".env.local",
});

/*
 * Switch the app to mock AI models (lib/constants.ts → isTestEnvironment).
 * Set here rather than with `export PLAYWRIGHT=True &&` in package.json:
 * pnpm runs scripts through cmd.exe on Windows, where `export` does not exist.
 * The web server and test workers both inherit this process's environment.
 */
process.env.PLAYWRIGHT ??= "True";

/* Use process.env.PORT by default and fallback to port 3000 */
const PORT = process.env.PORT || 3000;

/**
 * Set webServer.url and use.baseURL with the location
 * of the WebServer respecting the correct set port
 */
const baseURL = `http://localhost:${PORT}`;

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
	testDir: "./tests",
	/* Run tests in files in parallel */
	fullyParallel: true,
	/* Fail the build on CI if you accidentally left test.only in the source code. */
	forbidOnly: !!process.env.CI,
	/* Retry on CI only — flaky viewport/timing tests need a second chance */
	retries: process.env.CI ? 2 : 0,
	/* Opt out of parallel tests on CI. */
	workers: process.env.CI ? 2 : 8,
	/* Reporter to use. See https://playwright.dev/docs/test-reporters */
	reporter: "html",
	/* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
	use: {
		/* Base URL to use in actions like `await page.goto('/')`. */
		baseURL,

		/* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
		trace: "retain-on-failure",
	},

	/* Configure global timeout for each test */
	timeout: 60 * 1000,
	expect: {
		timeout: 30 * 1000,
	},

	/* Configure projects */
	projects: [
		{
			name: "setup",
			testMatch: /global\.setup\.ts/,
		},
		// Fully-mocked embed widget tests — no Clerk / OpenAI / Postgres needed.
		// Runs without setup dependency so it works on Dependabot/fork PRs.
		{
			name: "embed-mocked",
			testMatch: /e2e\/embed-widget\.test\.ts/,
			use: {
				...devices["Desktop Chrome"],
			},
		},
		{
			name: "e2e",
			testMatch: /e2e\/(?!embed-widget\.test\.ts).*\.test\.ts/,
			dependencies: ["setup"],
			use: {
				...devices["Desktop Chrome"],
			},
		},
		{
			name: "routes",
			testMatch: /routes\/.*.test.ts/,
			dependencies: ["setup"],
			use: {
				...devices["Desktop Chrome"],
			},
		},

		// {
		//   name: 'firefox',
		//   use: { ...devices['Desktop Firefox'] },
		// },

		// {
		//   name: 'webkit',
		//   use: { ...devices['Desktop Safari'] },
		// },

		/* Test against mobile viewports. */
		// {
		//   name: 'Mobile Chrome',
		//   use: { ...devices['Pixel 5'] },
		// },
		// {
		//   name: 'Mobile Safari',
		//   use: { ...devices['iPhone 12'] },
		// },

		/* Test against branded browsers. */
		// {
		//   name: 'Microsoft Edge',
		//   use: { ...devices['Desktop Edge'], channel: 'msedge' },
		// },
		// {
		//   name: 'Google Chrome',
		//   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
		// },
	],

	/* Run your local dev server before starting the tests */
	webServer: {
		command: "pnpm dev",
		url: `${baseURL}/ping`,
		timeout: 120 * 1000,
		reuseExistingServer: !process.env.CI,
	},
});
