// app.json 을 그대로 쓰고, Firebase 설정 파일 위치만 바꿔 끼운다.
// google-services.json 은 저장소가 공개라 깃에 올리지 않는다 → EAS 빌드에서는 비밀 파일 변수(GOOGLE_SERVICES_JSON)로 받고,
// 내 컴퓨터에서는 frontend/google-services.json 을 쓴다.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
