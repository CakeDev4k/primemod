#pragma once
#include "windhawk_api.h"

namespace WindhawkUtils {
template <typename F>
BOOL SetFunctionHook(F* alvo, F* novo, F** original) {
    return Wh_SetFunctionHook(reinterpret_cast<void*>(alvo), reinterpret_cast<void*>(novo), reinterpret_cast<void**>(original));
}
class StringSetting {
   public:
    explicit StringSetting(PCWSTR s) : s_(s) {}
    StringSetting(StringSetting&& o) noexcept : s_(o.s_) { o.s_ = nullptr; }
    StringSetting(const StringSetting&) = delete;
    StringSetting& operator=(const StringSetting&) = delete;
    ~StringSetting() { if (s_) Wh_FreeStringSetting(s_); }
    template <typename... A>
    static StringSetting make(PCWSTR nome, A... a) { return StringSetting(Wh_GetStringSetting(nome, a...)); }
    operator PCWSTR() const { return s_; }
    PCWSTR get() const { return s_; }
   private:
    PCWSTR s_;
};
}  // namespace WindhawkUtils
