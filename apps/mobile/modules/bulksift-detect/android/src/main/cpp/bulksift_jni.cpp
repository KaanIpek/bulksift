// JNI door into the C shim.
//
// Every buffer arrives as a direct ByteBuffer laid over memory JavaScript owns
// (Expo's TypedArray.toDirectBuffer), so nothing is copied in either direction
// and the outputs are written where the caller will read them. Lengths are in
// ELEMENTS, as the shim expects, and are passed separately because a
// ByteBuffer only knows its size in bytes.
//
// A buffer that is not direct has no address. That cannot happen with the
// buffers Expo hands over, but the answer to "what if" is the shim's own bad-
// argument code rather than a null dereference: every function below refuses
// instead of calling through.
#include <jni.h>

#include <cstdint>

#include "BulkSiftShim.h"

namespace {

template <typename T>
T* at(JNIEnv* env, jobject buffer) {
  return buffer ? static_cast<T*>(env->GetDirectBufferAddress(buffer)) : nullptr;
}

}  // namespace

extern "C" {

JNIEXPORT jint JNICALL
Java_expo_modules_bulksiftdetect_BulkSiftNative_run(
    JNIEnv* env, jobject,
    jobject src, jint srcLen,
    jobject params, jint paramCount,
    jobject outGray, jint outGrayLen,
    jobject outMeta, jint outMetaLen,
    jobject outComps, jint outCompsLen) {
  const uint8_t* s = at<const uint8_t>(env, src);
  const int32_t* p = at<const int32_t>(env, params);
  float* g = at<float>(env, outGray);
  int32_t* m = at<int32_t>(env, outMeta);
  int32_t* c = at<int32_t>(env, outComps);
  if (!s || !p || !g || !m || !c) return -1;
  return bulksift_detect_run(s, srcLen, p, paramCount, g, outGrayLen, m, outMetaLen,
                             c, outCompsLen);
}

JNIEXPORT jint JNICALL
Java_expo_modules_bulksiftdetect_BulkSiftNative_loadIndex(
    JNIEnv* env, jobject, jobject data, jint len) {
  const uint8_t* d = at<const uint8_t>(env, data);
  if (!d) return -1;
  return bulksift_index_load(d, len);
}

JNIEXPORT jboolean JNICALL
Java_expo_modules_bulksiftdetect_BulkSiftNative_search(
    JNIEnv* env, jobject, jobject query, jint queryLen, jobject out4) {
  const uint8_t* q = at<const uint8_t>(env, query);
  int32_t* o = at<int32_t>(env, out4);
  if (!q || !o) return JNI_FALSE;
  bulksift_index_search(q, queryLen, o);
  return JNI_TRUE;
}

JNIEXPORT jint JNICALL
Java_expo_modules_bulksiftdetect_BulkSiftNative_describe(
    JNIEnv* env, jobject,
    jobject src, jint srcLen,
    jobject params, jint paramCount,
    jobject quad, jint quadCount,
    jboolean flipped,
    jobject outDesc, jint outDescLen,
    jobject outStrip, jint outStripLen) {
  const uint8_t* s = at<const uint8_t>(env, src);
  const int32_t* p = at<const int32_t>(env, params);
  const double* q = at<const double>(env, quad);
  uint8_t* d = at<uint8_t>(env, outDesc);
  uint8_t* st = at<uint8_t>(env, outStrip);
  if (!s || !p || !q || !d || !st) return -1;
  return bulksift_describe_quad(s, srcLen, p, paramCount, q, quadCount,
                                flipped == JNI_TRUE ? 1 : 0,
                                d, outDescLen, st, outStripLen);
}

JNIEXPORT jint JNICALL
Java_expo_modules_bulksiftdetect_BulkSiftNative_stripDistance(
    JNIEnv* env, jobject, jint row, jobject strip, jint stripLen) {
  const uint8_t* s = at<const uint8_t>(env, strip);
  if (!s) return -1;
  return bulksift_index_strip_distance(row, s, stripLen);
}

JNIEXPORT jint JNICALL
Java_expo_modules_bulksiftdetect_BulkSiftNative_topK(
    JNIEnv* env, jobject, jobject query, jint queryLen, jint k, jobject outPairs,
    jint outLen) {
  const uint8_t* q = at<const uint8_t>(env, query);
  int32_t* o = at<int32_t>(env, outPairs);
  if (!q || !o) return 0;
  return bulksift_index_topk(q, queryLen, k, o, outLen);
}

}  // extern "C"
