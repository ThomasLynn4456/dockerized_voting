# Build the Spring Boot application.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace

COPY backend/Gp3/.mvn/ .mvn/
COPY backend/Gp3/mvnw backend/Gp3/pom.xml ./
RUN chmod +x mvnw && ./mvnw -q -DskipTests dependency:go-offline

COPY backend/Gp3/src ./src
RUN ./mvnw -q -DskipTests package

# Use a stable distribution for the raster converters and HEIC decoder.
FROM eclipse-temurin:21-jre-noble AS runtime
RUN sed -i 's|http://|https://|g' /etc/apt/sources.list.d/ubuntu.sources && apt-get -o Acquire::Retries=3 update && apt-get install -y --no-install-recommends imagemagick libheif-plugin-libde265 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Integration tests use the same raster libraries as production, plus a JDK.
FROM runtime AS test
COPY --from=eclipse-temurin:21-jdk-noble /opt/java/openjdk /opt/java/openjdk
COPY --from=build /root/.m2 /root/.m2
COPY --from=build /workspace /workspace
WORKDIR /workspace

# Run only the packaged application in the final image.
FROM runtime AS app
COPY --from=build /workspace/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
