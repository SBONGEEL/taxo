// يُطلب من الصفحة القديمة على الآيفون وحدَه (`customer-app/index.html`) — ينقله إلى هذه النسخة بلا أن تُضاف صفحةٌ إلى الرجوع. وحذفُه وحدَه رجوع.
location.replace("__BASE__/" + location.search + location.hash);
