import { createContext, useContext } from "react";

export const PermissionContext = createContext(null);

export const usePermissions = () => {
    const context = useContext(PermissionContext);

    if (!context) {
        throw new Error(
            "usePermissions must be used inside PermissionProvider."
        );
    }

    return context;
};
