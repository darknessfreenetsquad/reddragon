# Migration blocked: `plugins/grupo-destraba.js`

The source registers `destraba`, `deztraba`, and `clear`, then replies twice with `global.destraba`. The target project does not define that value or a matching response setting, and the intended text cannot be recovered from this source file alone. No runnable plugin was created to avoid inventing the user-visible message or relying on an undefined global. Configure and supply the intended English response text before porting.
