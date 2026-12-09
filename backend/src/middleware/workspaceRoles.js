export const staffRoles = ['operator', 'salesman'];

export function authorize(...roles) {
  return (req, res, next) => {
    if (req.user.workspaceRole === 'owner' || roles.includes(req.user.workspaceRole)) return next();
    return res.status(403).json({ success: false, message: 'You do not have access to this action.' });
  };
}
