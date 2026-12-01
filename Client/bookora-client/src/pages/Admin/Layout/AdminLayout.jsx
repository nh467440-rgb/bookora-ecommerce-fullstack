import React from 'react';
import PortalLayout from '../../../components/Layout/PortalLayout.jsx';

/**
 * AdminLayout: Wrapper chuyển tiếp sử dụng PortalLayout với role="admin"
 */
export const AdminLayout = (props) => {
  return <PortalLayout role="admin" {...props} />;
};

export default AdminLayout;
