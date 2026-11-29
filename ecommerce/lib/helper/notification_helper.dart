import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:ecommerce/core/di/injection.dart' as clean_di;
import 'package:ecommerce/features/chat/presentation/bloc/chat_bloc.dart';
import 'package:ecommerce/features/chat/presentation/bloc/chat_event.dart';
import 'package:ecommerce/features/chat/enums/user_type_enum.dart';
import 'package:ecommerce/features/notification/presentation/bloc/notification_bloc.dart';
import 'package:ecommerce/features/notification/domain/models/notification_body_model.dart';
import 'package:ecommerce/features/order/presentation/bloc/order_bloc.dart';
import 'package:ecommerce/helper/auth_helper.dart';
import 'package:ecommerce/helper/route_helper.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:ecommerce/util/app_constants.dart';
import 'package:get/get.dart';
import 'package:path_provider/path_provider.dart';
import 'package:http/http.dart' as http;
import 'package:ecommerce/features/dashboard/screens/dashboard_screen.dart';
import 'package:ecommerce/features/notification/presentation/widgets/notifiation_popup_dialog_widget.dart';

class NotificationHelper {
  static Future<void> initialize(
    FlutterLocalNotificationsPlugin flutterLocalNotificationsPlugin,
  ) async {
    var androidInitialize = const AndroidInitializationSettings(
      'notification_icon',
    );
    var iOSInitialize = const DarwinInitializationSettings();
    var initializationsSettings = InitializationSettings(
      android: androidInitialize,
      iOS: iOSInitialize,
    );
    flutterLocalNotificationsPlugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >()!
        .requestNotificationsPermission();
    flutterLocalNotificationsPlugin.initialize(
      settings: initializationsSettings,
      onDidReceiveNotificationResponse: (NotificationResponse load) async {
        try {
          NotificationBodyModel payload;
          if (load.payload!.isNotEmpty) {
            payload = NotificationBodyModel.fromJson(jsonDecode(load.payload!));
            if (payload.notificationType == NotificationType.order) {
              if (AuthHelper.isGuestLoggedIn()) {
                Get.to(
                  () => const DashboardScreen(pageIndex: 3, fromSplash: false),
                );
              } else {
                Get.offAllNamed(
                  RouteHelper.getOrderDetailsRoute(
                    int.parse(payload.orderId.toString()),
                    fromNotification: true,
                  ),
                );
              }
            } else if (payload.notificationType == NotificationType.general) {
              Get.offAllNamed(
                RouteHelper.getNotificationRoute(fromNotification: true),
              );
            } else {
              Get.offAllNamed(
                RouteHelper.getChatRoute(
                  notificationBody: payload,
                  conversationID: payload.conversationId,
                  fromNotification: true,
                ),
              );
            }
          }
        } catch (_) {}
        return;
      },
    );

    FirebaseMessaging.onMessage.listen((RemoteMessage message) {
      if (kDebugMode) {
        print(
          "onMessage: ${message.notification!.title}/${message.notification!.body}/${message.notification!.titleLocKey}",
        );
        print("onMessage type: ${message.data['type']}/${message.data}");
      }
      if (message.data['type'] == 'message' &&
          Get.currentRoute.startsWith(RouteHelper.messages)) {
        if (AuthHelper.isLoggedIn()) {
          final chatBloc = clean_di.getIt<ChatBloc>();
          chatBloc.add(const ConversationListRequested(offset: 1));
          final int conversationId = int.parse(
            message.data['conversation_id'].toString(),
          );
          if (chatBloc.state.messageModel?.conversation?.id == conversationId) {
            chatBloc.add(
              MessagesRequested(
                offset: 1,
                notificationBody: NotificationBodyModel(
                  notificationType: NotificationType.message,
                  adminId: message.data['sender_type'] == UserType.admin.name
                      ? 0
                      : null,
                  restaurantId:
                      message.data['sender_type'] == UserType.vendor.name
                      ? 0
                      : null,
                  deliverymanId:
                      message.data['sender_type'] == UserType.delivery_man.name
                      ? 0
                      : null,
                ),
                conversationId: conversationId,
              ),
            );
          } else {
            NotificationHelper.showNotification(
              message,
              flutterLocalNotificationsPlugin,
              false,
            );
          }
        }
      } else if (message.data['type'] == 'message' &&
          Get.currentRoute.startsWith(RouteHelper.conversation)) {
        if (AuthHelper.isLoggedIn()) {
          clean_di.getIt<ChatBloc>().add(
            const ConversationListRequested(offset: 1),
          );
        }
        NotificationHelper.showNotification(
          message,
          flutterLocalNotificationsPlugin,
          false,
        );
      } else {
        NotificationHelper.showNotification(
          message,
          flutterLocalNotificationsPlugin,
          false,
        );
        if (AuthHelper.isLoggedIn()) {
          clean_di.getIt<OrderBloc>().add(const RunningOrdersRequested(1));
          clean_di.getIt<OrderBloc>().add(const HistoryOrdersRequested(1));
          clean_di.getIt<NotificationBloc>().add(
            const NotificationListRequested(reload: true),
          );
        }
      }

      Map<String, String> payloadData = {
        'title': '${message.data['title']}',
        'body': '${message.data['body']}',
        'order_id': '${message.data['order_id']}',
        'image': '${message.data['image']}',
        'type': '${message.data['type']}',
      };

      PayloadModel payload = PayloadModel.fromJson(payloadData);

      if (kIsWeb) {
        showDialog(
          context: Get.context!,
          builder: (context) =>
              Center(child: NotificationPopUpDialogWidget(payload)),
        );
      }
    });

    FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
      if (kDebugMode) {
        print(
          "onOpenApp: ${message.notification!.title}/${message.notification!.body}/${message.notification!.titleLocKey}",
        );
      }
      try {
        if ( /*message.data != null ||*/ message.data.isNotEmpty) {
          NotificationBodyModel notificationBody = convertNotification(
            message.data,
          );
          if (notificationBody.notificationType == NotificationType.order) {
            Get.offAllNamed(
              RouteHelper.getOrderDetailsRoute(
                int.parse(message.data['order_id']),
                fromNotification: true,
              ),
            );
          } else if (notificationBody.notificationType ==
              NotificationType.general) {
            Get.offAllNamed(
              RouteHelper.getNotificationRoute(fromNotification: true),
            );
          } else {
            Get.offAllNamed(
              RouteHelper.getChatRoute(
                notificationBody: notificationBody,
                conversationID: notificationBody.conversationId,
                fromNotification: true,
              ),
            );
          }
        }
      } catch (_) {}
    });
  }

  static Future<void> showNotification(
    RemoteMessage message,
    FlutterLocalNotificationsPlugin fln,
    bool data,
  ) async {
    if (!GetPlatform.isIOS) {
      String? title;
      String? body;
      String? orderID;
      String? image;
      NotificationBodyModel notificationBody = convertNotification(
        message.data,
      );
      if (data) {
        title = message.data['title'];
        body = message.data['body'];
        orderID = message.data['order_id'];
        image =
            (message.data['image'] != null && message.data['image'].isNotEmpty)
            ? message.data['image'].startsWith('http')
                  ? message.data['image']
                  : '${AppConstants.baseUrl}/storage/app/public/notification/${message.data['image']}'
            : null;
      } else {
        title = message.notification!.title;
        body = message.notification!.body;
        orderID = message.notification!.titleLocKey;
        if (GetPlatform.isAndroid) {
          image =
              (message.notification!.android!.imageUrl != null &&
                  message.notification!.android!.imageUrl!.isNotEmpty)
              ? message.notification!.android!.imageUrl!.startsWith('http')
                    ? message.notification!.android!.imageUrl
                    : '${AppConstants.baseUrl}/storage/app/public/notification/${message.notification!.android!.imageUrl}'
              : null;
        } else if (GetPlatform.isIOS) {
          image =
              (message.notification!.apple!.imageUrl != null &&
                  message.notification!.apple!.imageUrl!.isNotEmpty)
              ? message.notification!.apple!.imageUrl!.startsWith('http')
                    ? message.notification!.apple!.imageUrl
                    : '${AppConstants.baseUrl}/storage/app/public/notification/${message.notification!.apple!.imageUrl}'
              : null;
        }
      }

      if (image != null && image.isNotEmpty) {
        try {
          await showBigPictureNotificationHiddenLargeIcon(
            title,
            body,
            orderID,
            notificationBody,
            image,
            fln,
          );
        } catch (e) {
          await showBigTextNotification(
            title,
            body!,
            orderID,
            notificationBody,
            fln,
          );
        }
      } else {
        await showBigTextNotification(
          title,
          body!,
          orderID,
          notificationBody,
          fln,
        );
      }
    }
  }

  static Future<void> showTextNotification(
    String title,
    String body,
    String orderID,
    NotificationBodyModel? notificationBody,
    FlutterLocalNotificationsPlugin fln,
  ) async {
    const AndroidNotificationDetails androidPlatformChannelSpecifics =
        AndroidNotificationDetails(
          'addismart',
          'addismart',
          playSound: true,
          importance: Importance.max,
          priority: Priority.max,
          sound: RawResourceAndroidNotificationSound('notification'),
        );
    const NotificationDetails platformChannelSpecifics = NotificationDetails(
      android: androidPlatformChannelSpecifics,
    );
    await fln.show(
      id: 0,
      title: title,
      body: body,
      notificationDetails: platformChannelSpecifics,
      payload: notificationBody != null
          ? jsonEncode(notificationBody.toJson())
          : null,
    );
  }

  static Future<void> showBigTextNotification(
    String? title,
    String body,
    String? orderID,
    NotificationBodyModel? notificationBody,
    FlutterLocalNotificationsPlugin fln,
  ) async {
    BigTextStyleInformation bigTextStyleInformation = BigTextStyleInformation(
      body,
      htmlFormatBigText: true,
      contentTitle: title,
      htmlFormatContentTitle: true,
    );
    AndroidNotificationDetails androidPlatformChannelSpecifics =
        AndroidNotificationDetails(
          'addismart',
          'addismart',
          importance: Importance.max,
          styleInformation: bigTextStyleInformation,
          priority: Priority.max,
          playSound: true,
          sound: const RawResourceAndroidNotificationSound('notification'),
        );
    NotificationDetails platformChannelSpecifics = NotificationDetails(
      android: androidPlatformChannelSpecifics,
    );
    await fln.show(
      id: 0,
      title: title,
      body: body,
      notificationDetails: platformChannelSpecifics,
      payload: notificationBody != null
          ? jsonEncode(notificationBody.toJson())
          : null,
    );
  }

  static Future<void> showBigPictureNotificationHiddenLargeIcon(
    String? title,
    String? body,
    String? orderID,
    NotificationBodyModel? notificationBody,
    String image,
    FlutterLocalNotificationsPlugin fln,
  ) async {
    final String largeIconPath = await _downloadAndSaveFile(image, 'largeIcon');
    final String bigPicturePath = await _downloadAndSaveFile(
      image,
      'bigPicture',
    );
    final BigPictureStyleInformation bigPictureStyleInformation =
        BigPictureStyleInformation(
          FilePathAndroidBitmap(bigPicturePath),
          hideExpandedLargeIcon: true,
          contentTitle: title,
          htmlFormatContentTitle: true,
          summaryText: body,
          htmlFormatSummaryText: true,
        );
    final AndroidNotificationDetails androidPlatformChannelSpecifics =
        AndroidNotificationDetails(
          'addismart',
          'addismart',
          largeIcon: FilePathAndroidBitmap(largeIconPath),
          priority: Priority.max,
          playSound: true,
          styleInformation: bigPictureStyleInformation,
          importance: Importance.max,
          sound: const RawResourceAndroidNotificationSound('notification'),
        );
    final NotificationDetails platformChannelSpecifics = NotificationDetails(
      android: androidPlatformChannelSpecifics,
    );
    await fln.show(
      id: 0,
      title: title,
      body: body,
      notificationDetails: platformChannelSpecifics,
      payload: notificationBody != null
          ? jsonEncode(notificationBody.toJson())
          : null,
    );
  }

  static Future<String> _downloadAndSaveFile(
    String url,
    String fileName,
  ) async {
    final Directory directory = await getApplicationDocumentsDirectory();
    final String filePath = '${directory.path}/$fileName';
    final http.Response response = await http.get(Uri.parse(url));
    final File file = File(filePath);
    await file.writeAsBytes(response.bodyBytes);
    return filePath;
  }

  static NotificationBodyModel convertNotification(Map<String, dynamic> data) {
    if (data['type'] == 'general') {
      return NotificationBodyModel(notificationType: NotificationType.general);
    } else if (data['type'] == 'order_status') {
      return NotificationBodyModel(
        notificationType: NotificationType.order,
        orderId: int.parse(data['order_id']),
      );
    } else {
      return NotificationBodyModel(
        notificationType: NotificationType.message,
        deliverymanId: data['sender_type'] == 'delivery_man' ? 0 : null,
        adminId: data['sender_type'] == 'admin' ? 0 : null,
        restaurantId: data['sender_type'] == 'vendor' ? 0 : null,
        conversationId: int.parse(data['conversation_id'].toString()),
      );
    }
  }
}

Future<dynamic> myBackgroundMessageHandler(RemoteMessage message) async {
  if (kDebugMode) {
    print(
      "onBackground: ${message.notification!.title}/${message.notification!.body}/${message.notification!.titleLocKey}",
    );
  }
}

class PayloadModel {
  PayloadModel({this.title, this.body, this.orderId, this.image, this.type});

  String? title;
  String? body;
  String? orderId;
  String? image;
  String? type;

  factory PayloadModel.fromRawJson(String str) =>
      PayloadModel.fromJson(json.decode(str));

  String toRawJson() => json.encode(toJson());

  factory PayloadModel.fromJson(Map<String, dynamic> json) => PayloadModel(
    title: json["title"],
    body: json["body"],
    orderId: json["order_id"],
    image: json["image"],
    type: json["type"],
  );

  Map<String, dynamic> toJson() => {
    "title": title,
    "body": body,
    "order_id": orderId,
    "image": image,
    "type": type,
  };
}
