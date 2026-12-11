import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";
import { ThemeProvider } from "@mui/material/styles";

import "../App.css";
import i18n from "../i18n.js";
import theme from "../modules/mui-theme.mjs";
import store from "#src/store";
import { setGameMode } from "#src/features/settings/settingsSlice";
import DesktopApp from "./shell/DesktopApp";

// The app is English only and always uses PvE data.
void i18n.changeLanguage("en");
store.dispatch(setGameMode("pve"));

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);
root.render(
    <Provider store={store}>
        <ThemeProvider theme={theme}>
            <div className="App">
                <MemoryRouter initialEntries={["/map/customs"]}>
                    <DesktopApp />
                </MemoryRouter>
            </div>
        </ThemeProvider>
    </Provider>,
);
